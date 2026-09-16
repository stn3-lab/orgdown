# ADR-0023: The Local Bridge Answers Only This Machine's Own Windows

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`request-guard.ts`, `server.ts`), `apps/desktop`, the Vite dev proxy, `apps/web`; `F-IA-001`, `F-CI-004`, `F-CI-005`, `F-DP-007`

## Context

The local bridge is a loopback HTTP service, and it is not a passive one. Given
one request it will:

* run the user's own CLI agent, in the user's workspace, with that agent's file
  access and network access — the same access the user granted it;
* write a capture into the journal (`POST /capture`);
* run the user's transcriber over an attachment (`POST /transcribe`);
* and, when the desktop shell names `ORGDOWN_WEB_ROOT`, serve the application
  itself.

Binding to `127.0.0.1` keeps other *machines* out. It does not keep the
*browser* out, because the browser is on this machine too, and any page the user
opens can post to `127.0.0.1:3000`.

Measured before this decision, through the same handler the socket reaches:

| Request | Before |
| :--- | :--- |
| A page on `evil.example` posting `text/plain` | `200` — the agent ran |
| A page on `evil.example` posting JSON | `200` — the agent ran; the browser's preflight hid only the *answer* |
| `Host: evil.example` (DNS rebinding) | `200` — the agent ran, and the answer was readable |
| `Origin: null` (sandboxed frame) | `200` — the agent ran |
| The window at `http://127.0.0.1:3000` | `200` |
| The command line (no `Origin`) | `200` |

The third row is the worst: after a rebinding the attacker's page is
same-origin with the bridge as far as the browser is concerned, so CORS is not a
defence at all. The first row is the quiet one: `text/plain` is a simple request,
so the browser delivers it without asking anyone — the page cannot read the
reply, and does not need to, because the side effect is the attack.

## Decision

Every request is judged **before anything is read from it**, and is served only
when both hold:

1. If `Host` is present, it names this machine: `localhost`, `::1` / `[::1]`, or
   any address in `127.0.0.0/8` — with or without a port, case-insensitively,
   with one trailing dot allowed.
2. If `Origin` is present, it is an `http`/`https` origin whose host is this
   machine, by the same rule.

Anything else is answered `403` with one fixed sentence. The refusal never
repeats what was sent, so it cannot be used to reflect anything.

A request with **neither** header is served, and that is deliberate: it is the
command line, `orgdown` itself, and the desktop's main process. Those are the
user's own programs on the user's own machine, and a program that can open this
port can already run `codex` without asking us.

The boundary is therefore not "local processes" but **"the browser"** — the one
caller that is acting for someone else.

### What this buys

* A page the user visits cannot start an agent, write a capture, or transcribe
  a file, whether it sends JSON or `text/plain`.
* A rebound page cannot read anything either, because the `Host` it must send is
  its own domain. This is the case CORS never covered.
* Nothing is parsed and nothing is started for a refused request, so a refusal
  has no side effect to leak.

### What it costs

* **No CORS, still.** The bridge keeps sending no `access-control-allow-origin`
  and answering no preflight. Two independent refusals, on purpose.
* **A dev server on the LAN cannot reach the agent API.** `vite --host` serves
  the app from `http://192.168.x.x:5173`, which is not a loopback origin, so the
  AI features report an unreachable bridge. Development mode is loopback-only;
  a phone on the same network is not a supported client of the agent bridge.
* **A remotely hosted web client is not supported** and would need an explicit
  token, which belongs to the security baseline (`ADR-0005`).
* **Loopback names are names, not identity.** A hostile program already running
  as this user can still reach the port. This guard narrows the browser's reach;
  it is not authentication, and it must not be the only answer if the bridge
  ever leaves `127.0.0.1`.

## Alternatives considered

* **CORS alone.** Refusing to *read* is not refusing to *act*: a `text/plain`
  POST is delivered and the agent runs. And after a rebinding there is no CORS
  check to pass at all.
* **A token in a header, baked into the app at build time.** This is where
  `ADR-0005` should land the day a client is not on this machine. It buys
  nothing today: the only clients are our own window and our own CLI, both
  already inside the boundary, and a token shipped inside a public web bundle is
  not a secret.
* **A UNIX domain socket or named pipe.** The strongest isolation, and it would
  suit the CLI and the shell. It breaks the renderer, which needs an HTTP origin
  to `fetch` from.
* **Refusing requests without an `Origin`.** Also refuses `curl` and the
  desktop's main process, and it is not what separates an attacker: a hostile
  page always has an origin.

## Compliance

* `apps/api/src/request-guard.ts` — `describeUntrustedRequest`, `isLoopbackHostName`,
  `hostNameOf`, `isLoopbackOrigin`.
* `apps/api/src/server.ts` — the guard runs first in `createRequestHandler`, so
  it precedes the body read on every route.
* `apps/api/src/request-guard.test.ts` — the rules, including duplicate headers
  and hosts that only look loopback.
* `apps/api/src/server.test.ts` — a cross-origin run does not start the agent; a
  request addressed to another name is refused; our own window is served.
