# ADR-0217: A Link Card Is Asked For

* **Status**: Accepted (implemented: the bridge route, the affordance, the
  memory beside the workspace, and the probe)
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last item `F-OE-006` has open: AC3,
  网页链接卡片 — "要抓一次才知道标题"; the backlog carried it as the one `B9`
  item that touches the network)
* **Scope**: what will be built in `apps/api` (a link-card route beside
  `/calendar/feed`), `apps/web` (an affordance on a link and a store beside the
  workspace); `ADR-0002` (the file is the truth), `ADR-0023` (the bridge answers
  only this machine), `ADR-0036` (nothing is sent without being asked),
  `ADR-0037`/`network.ts` (the one network switch), `ADR-0095` (a video card
  fetches nothing until pressed)

## Context

A note full of addresses reads badly: `https://…/some/long/path` tells a reader
nothing, and what they want is the page's **title**. Org cannot help — it stores
what the author wrote, and a title lives on somebody else's machine — so a link
card is the one thing in this feature that has to go out to the network.

That makes it the most constrained thing in `F-OE-006`. This application is
local-first (`ADR-0002`), it never sends anything nobody asked for (`ADR-0036`,
and `ADR-0095`'s card measures zero requests until it is pressed), the network
feature it already has is behind **one switch** (`.orgdown/network.json`, shared
by calendar subscriptions), and its bridge answers only this machine's own
windows (`ADR-0023`). A card that fetched on render would break all four at once.

This record decides the shape. The implementation is the next round, and the
decisions below are what it has to be measured against.

## Decision

### 1. The reader asks, and only for a link they wrote

A card is fetched when the reader asks for one — an affordance on the link itself
("取标题"), never on render. Opening a note must not tell a third party that it
was opened, for the reason `ADR-0095`'s card exists and measured: zero requests
until pressed.

Only `http`/`https` addresses are eligible, and only ones **written in the
document** (the same rule as a bare link, `ADR-0211`): nothing follows a
redirect into another resource, and no page's own links are crawled.

### 2. Through the bridge, and the press is the consent

The page cannot fetch another origin, and a browser fetching one directly would
put the reader's IP in a third party's log from a page they did not ask to leave.
So the request goes to the bridge (`apps/api`), beside `/calendar/feed`, whose
guards it shares: `http(s)` only, a timeout, a size cap, and a failure that names
itself.

**Correction (the same round, before implementing).** An earlier version of this
section said the route would be "subject to the same network switch as calendar
subscriptions". That is wrong, and reading the code is what showed it: the
workspace's switch (`.orgdown/network.json`) answers *"may the machine beside me
read what this workspace publishes"* — **inbound** access to the LAN
(`ADR-0037` §4) — while the feed route is loopback-only and guarded by nothing
but the address the user configured. Fetching a page for a card is the same kind
of act: **the thing that consents is the person pressing the affordance in their
own note** (`ADR-0036`), and a second switch would be a second answer to a
question this application has not been asking. The route is therefore loopback
only, like every other route a page of this application calls.

### 3. A title, or nothing — never a summary

The route answers with the page's `<title>` (and the host, which the address
itself already says). Not the description, not an image, not a favicon: each of
those is another request or another parse, and the title is what answers "what is
this link".

A page with no title, a refusal, a timeout or a `text/html` that is not HTML all
produce **no card** and one sentence naming what happened; the link stays exactly
what it was.

### 4. What was fetched is remembered beside the workspace, not in it

The title is not written into the document. The author's text is the truth
(`ADR-0002`), and a title this application fetched is not something the author
wrote. It is cached in a file beside the workspace (`.orgdown/link-cards.json`,
the shape `ADR-0166`/`ADR-0170`'s memories use: tolerant reading, a date, never
required) so the same link is not fetched twice, and deleting the file costs a
fetch and nothing else.

The cache is keyed by the address as written, and a card whose address has
changed is simply not the card any more.

## Consequences

* A link can say what it points at, on request, with the network switch as the
  one thing that decides whether this machine may go out at all.
* Nothing about a note that nobody presses anything on changes: no request, no
  card, no file.
* The feature is testable end to end against a local server, which is how the
  probe will measure it — a real page with a title, a page without one, and the
  switch off.

### Named, not hidden

* **Not a preview of the page.** No description, no screenshot, no embed: a card
  is a title and a host, and an embedded page is a different feature with its own
  trust story (`AC6`).
* **No automatic refresh.** A cached title stays until the reader asks again;
  there is no periodic crawl of a workspace's links.
* **No second switch.** The workspace's one switch answers the *inbound*
  question (§2), and asking "may this machine go out" is answered with the press
  (`ADR-0036`) rather than with a setting; adding a switch for it would be a
  second answer to a question this application has already answered once.
* **A card is not a link's identity.** Nothing resolves a title back to a
  document; the card describes where a link goes, and the link stays the text the
  author wrote.
* **The editor's live preview still shows the address.** A card inside the text
  being edited would be a control in the middle of what the caret moves through,
  and where it belongs is the same undecided question the video card left open
  (`ADR-0095` §5). The reading surfaces that draw a document with `OrgText` — the
  note page, entry cards, a hover preview, an included passage, the workbench's
  neighbour panel — offer it today; a canvas card shows a derived one-line
  preview, so it has no link to put it on.

## Alternatives considered

* **Fetch on render.** Rejected: it tells every site in a note that the note was
  opened, on every reload, without anybody asking (`ADR-0036`), and it is what
  `ADR-0095`'s card was built not to do.
* **Fetch from the page, not the bridge.** Rejected: a cross-origin request from
  the application's own page, with the reader's address in the site's log and no
  place for the workspace's switch to be enforced.
* **Write the title into the note.** Rejected: the author's file is theirs, and a
  fetched title is this application's reading of somebody else's page
  (`ADR-0002`); it would also go stale in the file where nobody can see why.
* **Remember titles in memory only.** Rejected: the same link would be fetched
  again on every reload, which is the traffic the switch exists to make explicit.
* **A summary or a screenshot.** Rejected: more requests, more parsing, and more
  of somebody else's page than the question needs.

## Compliance

**Implemented.**

* **The route** (`apps/api/src/links/title.ts`, `POST /links/title`):
  * `apps/api/src/links/title.test.ts` — a page's title and host come back; a
    `file:` URL, a non-URL and a non-string are refused with 400; no title, a
    non-HTML answer, a 503 and an unreachable host each come back with their own
    sentence; a page past the size cap is refused by name; and `titleOf` takes
    the first `<title>`, tidies its whitespace and decodes what a title carries.
  * `apps/api/src/server.test.ts` — the route answers with a title through the
    real handler (with `fetch` injected) and refuses a `file:` address.
  * `titleOf` is a pure function over the page's text, so the parsing rules are
    pinned without a network at all.
* **The request** (`apps/web/src/shared/api/link-card-bridge.ts`, and
  `^/links/` beside the other bridge prefixes in `apps/web/vite.config.ts`): the
  address is all that is sent, and a failure comes back as the sentence to draw
  rather than as an exception — a card that could not be read is not a broken
  program. `link-card-bridge.test.ts` pins the request body and each sentence,
  including the one for a service that did not answer at all.
* **The memory** (`apps/web/src/shared/lib/link-cards/link-card-memory.ts`):
  `.orgdown/link-cards.json`, keyed by the address **as the document wrote it**,
  read tolerantly, and read *before* the bridge is asked.
  `link-card-memory.test.ts` covers half-written files, records with no title,
  keeping the cards that were already there, and two spellings of one page
  staying two links.
* **The affordance** (`apps/web/src/shared/components/LinkCard.tsx`, wired into
  `OrgText` for the `http(s)` links a document wrote — both `[[地址][说明]]` and
  an address typed as itself, `ADR-0211`): the link is drawn as it always was,
  the answer is drawn **beside** it, and the document is not touched. A `mailto:`
  gets no affordance, because there is nothing on the other end to read a title
  from. `LinkCard.test.tsx` holds the rules a probe cannot see — nothing is asked
  on render, the address sent is the address written, the memory is read first,
  a page with no title still leaves the link alone — and every one of them fails
  when the rule is removed.

**Measured** (`scripts/link-card-probe.mjs` — a page server this probe starts,
so every request is counted where it lands, plus the **packaged** application, so
what is measured is what ships; `pnpm verify` first):

* rendering the entry asked nobody anything — `{withTitle: 0, noTitle: 0}` at the
  server, and no title on screen. Fetching on render would make it three.
* pressing 「取标题：这篇报道」 fetched that address **once** and drew
  「本地测试页」 beside the link.
* the file in `journal/` is still the three lines the author wrote, address
  included, with no title in it; the title is in `.orgdown/link-cards.json` and
  nowhere else (`ADR-0002`).
* reloading and pressing again left the count at **1**: the remembered card is
  read before the network. **Falsification** (measured, then reverted): asking
  the bridge before reading the memory makes the probe report
  「刷新之后再按一次，那个地址一共被取了 2 次——记着的那张卡没有被先读。」
* a page with no `<title>` drew 「那个页面没有标题。」 instead of a card.
* with the workspace's LAN switch off (`{"lan": false}`), the third address was
  still fetched — §2's correction, measured rather than asserted. The clause this
  section used to carry ("with the switch off — the sentence instead") was
  written before that correction and contradicted it; the code, the probe and
  this section now say the same thing.

`pnpm verify` stays the gate.
