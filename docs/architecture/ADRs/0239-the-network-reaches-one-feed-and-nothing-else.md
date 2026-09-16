# ADR-0239: The Network Reaches One Feed and Nothing Else

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the third pass over the same boundary:
  `ADR-0237` found the hole, `ADR-0238` checked what a published address can
  reach, and this one asks the question the switch actually raises — **what else
  is on that socket?**)
* **Scope**: `apps/api/src/lan-boundary.test.ts` (new), the routes in
  `apps/api/src/server.ts`; `ADR-0037` §4 (the one switch), `ADR-0237` (the
  address decides)

## Context

Turning the workspace's calendar open to the network rebinds the service to
**every interface**: from that moment it is a server on the LAN, and the only
thing keeping the rest of it private is the request guard. `ADR-0237` fixed the
guard's blind spot; what had not been asked is whether the *route list* is what
the record says it is.

**Measured**, against a real service with the switch on, from this machine's LAN
address with a forged loopback `Host` (sixteen routes, the shapes a caller would
try):

| | |
| :--- | :--- |
| `GET /health`, `GET /agents`, `POST /agents/run` | 403 |
| `POST /calendar/feed`, `GET /calendar/feeds`, `POST /calendar/publish` | 403 |
| `POST /links/title` | 403 |
| `GET /plugins`, `POST /plugins/{run,trigger,import}` | 403 |
| `GET /share/links`, `POST /share/{publish,revoke}` | 403 |
| `POST /capture`, `POST /transcribe` | 403 |
| **control**: `GET /calendar/tok/planned.ics` (the right token) | **200** |

So the boundary is complete: the network gets one read-only feed — and the same
switch also publishes a page, which `ADR-0238` covers — and nothing else.

## Decision

### 1. The boundary is a test, and it covers every route

`apps/api/src/lan-boundary.test.ts` sends **every static route the service
answers** (nineteen shapes: the sixteen above plus the three plugin routes a
sweep can miss) as a request that arrived over a socket from the LAN with a
loopback `Host`, and requires 403 from each — then asserts the token'd feed is
200 **with the same forged-looking header**, so the exception is held at the same
time as the rule.

### 2. A new route has to be added to it

The list is checked against **the literals in `server.ts`**: the test reads the
file, collects everything compared against `url`/`path`, and fails when a route
is missing from the boundary list. Adding a route to the service and not to the
list therefore fails the suite, rather than quietly becoming reachable the next
time somebody turns the switch on. (A feed and a published page are patterns
rather than literals, and they are the exception the test asserts.)

### 3. Both halves are falsifiable

**Measured, each reverted**:

* removing the peer rule from `describeUntrustedRequest` fails the route test on
  its first line — `AssertionError: GET /health`;
* deleting one row from the list fails the coverage test with
  「server.ts 里有这些路由不在边界表里：/health——加一条路由就要加一行」.

## Consequences

* The switch can be described in one sentence, and the sentence is executable:
  *the network reaches one feed and nothing else.*
* The API suite is **377 tests, 0 failures**; the two new ones are the boundary
  itself and the thing that keeps it complete.
* The next route added to the bridge meets the question immediately, instead of
  after somebody's phone asks it.

## Named, not hidden

* **Not a firewall.** The service still listens on every interface while the
  switch is on — that is what publishing a feed means — and this is an
  application-level boundary, not a network one.
* **Not the desktop's port.** The packaged application serves its window from the
  same service on loopback; a workspace with the switch off never opens the LAN
  at all (`resolveCalendarLan` decides the bind address once, at startup).
* **Not a proof about future routes.** It is a proof about today's, plus a check
  that tomorrow's has to be named — which is as far as a test can go.

## Alternatives considered

* **A pattern rule at the router** (allow `/calendar/…ics` and `/share/…`, deny
  the rest). Rejected: that is what the guard already does by *refusing first*
  and letting two patterns through, and a second allow-list is a second place for
  the two to disagree.
* **Only the routes with side effects.** Rejected: `/health` leaks nothing, but a
  boundary that is argued route by route is one somebody will argue wrongly;
  refusing all of them is one rule.
* **Trusting the manual sweep.** Rejected: the sweep is this record's evidence,
  and the test is what keeps the evidence true (the coverage half exists because
  the sweep itself had missed three plugin routes).

## Compliance

* `apps/api/src/lan-boundary.test.ts` — nineteen routes refused over the LAN,
  one feed served, and the list checked against `server.ts`.
* Both mutations above were measured and reverted.
* `pnpm verify` stays the gate.
