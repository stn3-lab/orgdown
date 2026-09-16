/**
 * Who the local bridge is willing to answer (`ADR-0023`).
 *
 * The bridge runs the user's own agents and writes into their journal. Binding
 * to `127.0.0.1` keeps the *network* out, but a web page the user has open is
 * already inside the machine: its scripts can post to `127.0.0.1:3000` from the
 * browser, and a page whose domain resolves to `127.0.0.1` (DNS rebinding) can
 * even read the answers back. Both arrive with a `Host` header that is the
 * page's, not ours — which is what makes them separable from our own window.
 *
 * Two headers decide it, and both are written by the browser rather than by the
 * script that made the request:
 *
 * | Header | Ours | Theirs |
 * | :--- | :--- | :--- |
 * | `Host` | `127.0.0.1:3000`, `localhost:5173`, `[::1]:3000` | their domain, under rebinding |
 * | `Origin` | a loopback origin (same window, or the Vite dev server) | their own origin, or `null` |
 *
 * A request that carries neither header is not coming from a browser at all —
 * the command line, and the desktop's main process, talk to the bridge
 * directly. Those are allowed, because a program that can already reach this
 * port can do everything the bridge can; refusing them would only break the
 * tools that are supposed to use it.
 *
 * **And that reason stops being true the moment the port is not loopback-only.**
 * A workspace may open its calendar to the network (`.orgdown/network.json`,
 * `ADR-0037` §4), and the socket then binds every interface — so "a program that
 * can reach this port" includes the phone, the laptop on the sofa and anything
 * else on the network, and the headers are written by whoever is calling. So the
 * **socket's address** decides as well: a peer that is not this machine is
 * refused unless the route is one of the two read-only things the switch is for
 * (a published feed, a published page), which the server checks after this.
 */

/** A header as it arrives: one value, or several when it was repeated. */
export type HeaderValue = string | readonly string[] | undefined;

/** The headers that decide whether a request may be served. */
export interface TrustHeaders {
  /** Name the client asked for, as written in `Host`. */
  readonly host?: HeaderValue;
  /** Origin that made the request, as written in `Origin`. */
  readonly origin?: HeaderValue;
  /**
   * Address the request arrived from, as the socket reports it.
   *
   * Absent for a caller inside this process (a test, the desktop shell's own
   * wiring): there is no socket to read, and a caller that is already running
   * here is not the network. A real request always has one.
   */
  readonly peer?: string | undefined;
}

/** Answer for a request that came from somewhere else. */
const REFUSAL =
  'The bridge only answers requests addressed to it by name (127.0.0.1, localhost ' +
  'or [::1]) from an origin on this machine. Open the application instead of ' +
  'calling this port from a page.';

/** Answer for a request that arrived from another machine. */
const PEER_REFUSAL =
  'The bridge only answers this machine. A published calendar feed or page is the ' +
  'one thing the network may read.';

/**
 * Reports whether a socket address is this machine.
 *
 * The whole `127.0.0.0/8` block, IPv6 loopback, and the IPv4-mapped forms a
 * dual-stack socket reports (`::ffff:127.0.0.1`) — a request that arrived over
 * loopback must not be refused because the kernel wrote the address one way
 * rather than another. A zone suffix (`::1%lo0`) is the same address.
 *
 * @param address - `socket.remoteAddress`, as Node reports it.
 * @returns Whether the peer is this machine.
 */
export const isLoopbackAddress = (address: string): boolean => {
  const withoutZone = address.trim().toLowerCase().split('%')[0] ?? '';
  const mapped = withoutZone.startsWith('::ffff:') ? withoutZone.slice('::ffff:'.length) : withoutZone;
  return isLoopbackHostName(mapped);
};

/**
 * Reports whether a host name means this machine.
 *
 * The whole `127.0.0.0/8` block counts, not just `127.0.0.1`: it is loopback by
 * definition, and a machine may be reached through any of its addresses. IPv6
 * loopback is written `::1`, with brackets when it carried a port. A trailing
 * dot (`localhost.`) is the same name written as a fully qualified one.
 *
 * @param name - Host name, without a port.
 * @returns Whether the name is loopback.
 */
export const isLoopbackHostName = (name: string): boolean => {
  const normalized = name.trim().toLowerCase().replace(/\.$/u, '');
  return (
    normalized === 'localhost' ||
    normalized === '::1' ||
    normalized === '[::1]' ||
    /^127(\.\d{1,3}){3}$/u.test(normalized)
  );
};

/**
 * Reads the name out of a `Host` header.
 *
 * `Host` may carry a port, and IPv6 hosts carry colons of their own, so the
 * port is only stripped when it is unambiguous: brackets decide it for IPv6,
 * and a single colon decides it for everything else. Anything unexpected is
 * handed back whole, which fails the check rather than passing it.
 *
 * @param value - `Host` header value.
 * @returns The host name, or `null` when there is none to read.
 */
export const hostNameOf = (value: string): string | null => {
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }

  if (trimmed.startsWith('[')) {
    const closing = trimmed.indexOf(']');
    return closing === -1 ? null : trimmed.slice(0, closing + 1);
  }

  const firstColon = trimmed.indexOf(':');
  if (firstColon === -1) {
    return trimmed;
  }

  // More than one colon without brackets is a bare IPv6 address (`::1`), not a
  // host and a port.
  return firstColon === trimmed.lastIndexOf(':') ? trimmed.slice(0, firstColon) : trimmed;
};

/**
 * Reports whether an `Origin` came from this machine.
 *
 * `null`, `file:///…` and anything unparseable are refused: nothing we ship
 * runs from them, and a sandboxed frame that reports `null` is exactly the kind
 * of caller this guard exists to turn away.
 *
 * @param value - `Origin` header value.
 * @returns Whether the origin is a loopback `http(s)` origin.
 */
export const isLoopbackOrigin = (value: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  // `hostname` keeps the brackets on IPv6, which `isLoopbackHostName` expects.
  return isLoopbackHostName(parsed.hostname);
};

/**
 * Describes why a request must not be served.
 *
 * Checked before anything is read from the request, so a request that is turned
 * away has no effect at all — no body parsed, no agent started, no file
 * written.
 *
 * @param headers - Request headers; absent means a client that sends none.
 * @returns The reason to refuse, or `null` when the request may proceed.
 */
export const describeUntrustedRequest = (headers: TrustHeaders = {}): string | null => {
  const { host, origin, peer } = headers;

  /*
   * First, because it is the one fact the caller cannot write: where the request
   * came from. Everything below is a header, and headers are the caller's words.
   */
  if (peer !== undefined && !isLoopbackAddress(peer)) {
    return PEER_REFUSAL;
  }

  if (host !== undefined) {
    const name = typeof host === 'string' ? hostNameOf(host) : null;
    if (name === null || !isLoopbackHostName(name)) {
      return REFUSAL;
    }
  }

  if (origin !== undefined) {
    if (typeof origin !== 'string' || !isLoopbackOrigin(origin)) {
      return REFUSAL;
    }
  }

  return null;
};
