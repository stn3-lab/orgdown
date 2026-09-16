# ADR-0236: Nothing Leaves the Machine Unless Somebody Asked

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the local-first promise written in the
  application's own entry file, which nothing in the gate was watching)
* **Scope**: `scripts/local-only-probe.mjs`, `docs/guides/ui-probes.md`;
  `ADR-0002` (the text is the truth, and it is the user's), `ADR-0036` (nothing
  is sent without being asked), `ADR-0095`/`ADR-0217` (the two features that do
  go out, and only when pressed)

## Context

`apps/web/index.html` states the promise as a design decision:

> No web fonts: the interface uses the system stack (SF on Apple hardware, the
> platform's own face elsewhere). That keeps the app local-first — no
> third-party request on load — and matches the reference interface, which is
> set in the system font.

That promise breaks **silently, and in the worst possible direction**. A font
import, an analytics snippet, a CDN link for an icon set — each one works
perfectly, each one looks like a convenience, and each one tells somebody else's
server that this workspace was opened. The three features that legitimately reach
out are already held in the other direction (`ADR-0095`'s video card and
`ADR-0217`'s link card both measure *zero requests until pressed*, through the
bridge), but **nothing was watching the rest of the interface**.

## Decision

### 1. Every request the page makes is watched, and it has to be ours

`scripts/local-only-probe.mjs` attaches a request listener and then walks the six
screens (`networkidle` per route), opens a note, hovers an entry card, opens the
quick switcher and opens the chat panel — the things a reader does on the way
through their own workspace. Every request that is not `blob:`, `data:` or
`about:` has to belong to the page's own origin; **measured: 6,962 requests, all
from `http://127.0.0.1:4399`** (a development server serves many module requests;
the count is not the point, the origins are).

### 2. The line is the product's own

An address **the reader acts on** may leave — pressing play on a video
(`ADR-0095`), asking a link for its title (`ADR-0217`, through the bridge) — and
both of those already have probes that measure "nothing until pressed". Opening a
document may not. The probe enforces the second half, which is the half that had
no guard.

### 3. It is falsifiable by one line of HTML

**Measured**: an `<img src="https://example.com/tracker.png">` anywhere in the
interface fails it with 「✗ https://example.com  e.g.
https://example.com/tracker.png」 and 「1 个不是本机的来源被请求了：打开一次工作区
不该告诉别人。」; removing the image is green again.

## Consequences

* A font, a tracker or a CDN dependency cannot arrive unnoticed: the failure names
  the origin and one example URL.
* The gate now holds both halves of the local-first promise: the *reading* side
  (nothing goes out) and the *acting* side (the two features that do go out
  measure zero until pressed, in their own probes).
* The probe also documents the boundary, so the next person adding an embed has a
  rule to read rather than a rule to guess.

## Named, not hidden

* **Not about what the bridge does.** `apps/api` is this machine's service, and
  its own routes (agents, plugins, link titles) are same-origin to the page. What
  a *plugin* reaches is the plugin's business, declared in its manifest and
  refused by the host when it asks for something it did not declare.
* **Not a claim about the packaged application's request count.** The dev server
  serves modules one by one (6,962 requests); the packaged build loads a bundle,
  and this probe's question is origins, not volume.
* **Not every gesture.** The probe walks reading surfaces and the two panels a
  reader opens on the way; pressing play on a video *would* leave, and is held by
  `ADR-0095`'s own probe instead.

## Alternatives considered

* **A Content Security Policy instead.** Tempting, and a different decision: a CSP
  is a browser-enforced rule that also has to allow the two features that
  legitimately reach out, and it belongs to the packaged application as much as to
  the page. This record is the measurement; a CSP would be its enforcement.
* **Reading `index.html` in a test.** Rejected: the promise is about what the
  *running* interface requests, and a stylesheet or a component can break it from
  anywhere.
* **Trusting the font comment.** Rejected for the reason this family of rounds
  exists (`ADR-0220`–`ADR-0235`): a written decision is a promise, and a promise
  nobody measures is a habit, not a rule.

## Compliance

* `scripts/local-only-probe.mjs` — 6,962 requests across six routes, a note, a
  hover, the switcher and the chat panel: one origin, and it is this machine's.
* The mutation in §3 was measured and reverted.
* The probe is listed in `docs/guides/ui-probes.md`, which `check:probes`
  enforces (`ADR-0235`), and `pnpm verify` stays the gate.
