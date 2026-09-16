# ADR-0237: The Address Decides, Not the Header

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by asking what the bridge's own trust
  rule assumes: *"a program that can already reach this port can do everything
  the bridge can"* — which stops being true the moment the port is not
  loopback-only)
* **Scope**: `apps/api/src/request-guard.ts`, `apps/api/src/server.ts`, their
  tests; `ADR-0023` (who the bridge answers), `ADR-0037` §4 (the one network
  switch), `ADR-0050` (published pages)

## Context

`request-guard.ts` decides who the local bridge answers, and it says why a
request with **no browser headers at all** is allowed:

> A request that carries neither header is not coming from a browser at all — the
> command line, and the desktop's main process, talk to the bridge directly.
> Those are allowed, **because a program that can already reach this port can do
> everything the bridge can**; refusing them would only break the tools that are
> supposed to use it.

That reasoning is sound **while the socket is loopback-only**. A workspace may
also open its calendar to the network (`.orgdown/network.json`, `ADR-0037` §4),
and the service then binds **every interface** — `0.0.0.0` — deliberately, so a
phone can subscribe. At that moment "a program that can already reach this port"
means the phone, the laptop on the sofa, and anything else on the network; and
the headers the guard reads are **written by whoever is calling**.

**Measured** against a service started with the switch on, from this machine's
LAN address:

| Request | Before |
| :--- | :--- |
| `GET /agents` with `Host: 127.0.0.1:<port>`, no `Origin` | **200** — the agent list |
| `POST /agents/run` the same way | **200 — and it ran the user's `codex`** |
| The same request with the honest `Host: <lan-ip>` | 403 |

So the switch that says *"let my phone read the calendar"* also said *"let the
network run programs on my machine"* to anyone who typed a header. The header
check was doing its job (`403` for an honest `Host`); what was missing is that a
caller's own words cannot be the only thing deciding whether they are this
machine.

## Decision

### 1. The socket's address is part of the decision

`describeUntrustedRequest` takes a `peer` — `request.socket.remoteAddress` — and
refuses a peer that is not this machine **before it looks at any header**. The
whole loopback block counts, as does IPv6 loopback, its zone-suffixed form
(`::1%lo0`) and the IPv4-mapped form a dual-stack socket reports
(`::ffff:127.0.0.1`); a request that arrived over loopback must not be refused
because the kernel wrote the address another way.

### 2. The exception stays exactly as wide as it was

The refusal flows into the branch that already existed: the **only** things the
network may reach are the read-only patterns the switch is for — a published
feed (`/calendar/<token>/<x>.ics`, `GET`, right token) and a published page —
and everything else (`/agents`, `/plugins`, a capture, a write) is refused no
matter how it is addressed.

### 3. A caller inside this process has no socket

`peer` is absent for a request built inside the process (a test, the desktop
shell's own wiring) — there is no socket to read, and a caller already running
here is not the network. A real request always has one. That keeps the rule the
same for the command line and the desktop, which never bind the network.

## Consequences

**Measured after the change**, with the switch on, from the LAN address:

| Request | After |
| :--- | :--- |
| `POST /agents/run`, forged `Host` | **403**, nothing ran |
| `GET /plugins`, forged `Host` | 403 |
| `GET /calendar/<token>/planned.ics` | **200** — the switch still does what it is for |
| `GET /calendar/<wrong>/planned.ics` | 403 |
| The same `GET /agents` from `127.0.0.1` | 200 |

* The trust boundary is now made of the one fact a caller cannot write.
* Three tests hold it in the gate (`request-guard.test.ts` two, `server.test.ts`
  one, with a request that arrives over a socket): the API suite is **374 tests,
  0 failures**.

## Named, not hidden

* **Not a proxy story.** The rule reads the socket the service accepted. A proxy,
  a tunnel or a port-forward in front of it would make every caller look local,
  and that is a deployment somebody else chose — the same boundary `ADR-0023`
  draws for `Host`.
* **Not a claim that the network reads nothing.** The feed and the published page
  are still served, by design and with the token; the record is about what *else*
  was reachable.
* **Not about the desktop's own window.** It talks over loopback and keeps
  working; so does the command line, which sends no socket check to fail.

## Alternatives considered

* **Bind the feed on a second socket.** Rejected as a larger change than the
  problem: two listeners, two ports to document, and the same rule to write
  anyway — the boundary belongs to the request, not to the socket.
* **Trust a `Host` header.** Rejected: it is the caller's own words, and the
  measurement above is what that costs.
* **Require a token on every route over the LAN.** Rejected: a token for the
  agent routes would be a credential in a file, and the desktop does not need one
  — the address already answers the question.

## Compliance

* `apps/api/src/request-guard.ts` — `isLoopbackAddress`, and the peer rule before
  any header. `request-guard.test.ts` covers the mapped and zone-suffixed forms
  and the refusal itself.
* `apps/api/src/server.ts` — the socket's address is passed with the headers, and
  the comment says why the reasoning in `ADR-0023` needed this half.
* `apps/api/src/server.test.ts` — a request that arrives over a socket is refused
  **and nothing runs** (the runner is a spy that must stay untouched).
* The manual measurements above were run against the real service on the LAN
  address, before and after; `pnpm verify` stays the gate.
