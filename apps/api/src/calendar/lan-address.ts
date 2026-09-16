/**
 * The address a phone would use (`ADR-0037` §4).
 *
 * A loopback feed is reachable by the machine and by nothing else, which is the
 * right default and useless for the calendar on somebody's phone. When a
 * workspace asks for the LAN, the dialog has to say *which* address to paste —
 * and it cannot be guessed from a request, because the request that asks came
 * from the machine itself.
 *
 * So the machine's own interfaces are read. A private address is preferred over
 * a routable one: the switch exposes a calendar to the local network, and an
 * address that only exists on that network is the one that says so.
 */

import { networkInterfaces } from 'node:os';

/** One address the machine answers on. */
export interface AddressCandidate {
  /** The interface's own address, e.g. `192.168.1.24`. */
  readonly address: string;
  /** Whether it is an address only this network can reach. */
  readonly isPrivate: boolean;
  /** Whether it is a loopback address, which is never offered. */
  readonly isLoopback: boolean;
}

/**
 * Whether an address belongs to a private network.
 *
 * The three ranges RFC 1918 sets aside, which is where a home or office network
 * lives: `10/8`, `172.16/12` and `192.168/16`. A link-local `169.254/16` is not
 * private in that sense — it means the machine failed to get a lease — so it is
 * not preferred either.
 *
 * @param address - IPv4 address.
 * @returns `true` when it is a private address.
 */
export const isPrivateAddress = (address: string): boolean => {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }
  const [first, second] = parts as [number, number, number, number];
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
};

/**
 * The addresses this machine answers on, loopback excluded.
 *
 * @param interfaces - The interface table; `os.networkInterfaces()` by default.
 * @returns The candidates, private ones first.
 */
export const lanCandidates = (
  interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces(),
): readonly AddressCandidate[] =>
  Object.values(interfaces)
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === 'IPv4')
    .map((entry) => ({
      address: entry.address,
      isLoopback: entry.internal,
      isPrivate: isPrivateAddress(entry.address),
    }))
    .filter((candidate) => !candidate.isLoopback)
    .sort((left, right) => Number(right.isPrivate) - Number(left.isPrivate));

/**
 * The address to show a user who is about to subscribe from another device.
 *
 * @param interfaces - The interface table; `os.networkInterfaces()` by default.
 * @returns The address, or `null` when this machine has no network address.
 */
export const preferredLanAddress = (
  interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces(),
): string | null => lanCandidates(interfaces)[0]?.address ?? null;
