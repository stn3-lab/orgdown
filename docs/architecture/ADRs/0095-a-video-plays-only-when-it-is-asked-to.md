# ADR-0095: A Video Plays Only When It Is Asked To

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/org/embeds.ts`); `apps/web`
  (`shared/components/VideoEmbed.tsx`, `shared/components/OrgText.tsx`, and the editor's second
  host: `features/org-editor/{model/live-preview.ts, model/widget-host.ts, ui/embed-widget.ts,
  ui/OrgEditor.tsx}`); `F-OE-006` US2/US3,
  AC-OE-006.2/006.3 (the summary-card half); `ADR-0002` (the file is the truth), `ADR-0050`
  (the other direction: what the network may *read* from us), `ADR-0088` (a paper is read where
  it is quoted — the precedent for rendering a document's target in place)

## Context

`F-OE-006` asks for video and web links to be *read* rather than merely linked, and notes do
contain addresses. Until now a pasted video URL was plain text with no behaviour at all.

The feature looks like an iframe and is really a **privacy decision**, because this product's
claim is that the workspace is a folder on the user's machine with no cloud behind it
(`ADR-0002`). A note that loads a third party's player when it is *opened* would mean:

* opening a file sends this machine's address, and whatever else a frame carries, to an
  advertising network;
* the file's text stops being the whole story of what the file does — the same note behaves
  differently with the network off, which is exactly the property a local-first store is
  supposed to have;
* a thumbnail or a title would be a *second* request, made before the reader asked for
  anything, to a host the file does not even name.

There was nothing in the repository to lean on either: `ADR-0050` is about what the network may
*read from* the workspace (publishing), not about what a page may *fetch*.

## Decision

### 1. Recognise the address, draw a card, load nothing

`packages/orgdown-core/src/org/embeds.ts` reads an address as a video when it is one of the shapes
people actually paste — YouTube's `watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`, and Vimeo's
`/123` or its player host — over `http`/`https` only. It answers with the provider, the video's
id, the address as written, and **the address a frame may be loaded from**, which is not always
the address that was written (below).

`loneVideoEmbedOf` narrows that to a **line that is nothing but the address**, with no
indentation. A link inside a sentence stays a link — turning part of a sentence into a player
would change what the sentence says — and an *indented* address stays text, because in Org an
indented line is a line inside something (a list item's child), where a card would take the item
apart.

The reading surface draws such a line as a card: the provider's name, the address, and a play
control, with one line under it saying 「播放前不会连网」 — stated before it happens rather than
discovered afterwards.

### 2. The frame is the provider's no-cookie host

The player is loaded from `youtube-nocookie.com/embed/<id>` rather than the ordinary
`youtube.com/embed/<id>`: the no-cookie host is the one that does not set tracking cookies until
playback. Vimeo's player host is used for Vimeo. The address the *reader* can open keeps
everything the note wrote (`t=`, `list=`, and the rest); only the frame is rewritten.

### 3. What the frame is allowed to be

`sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"` — a player needs to
run scripts and to be its own origin, to present, and to open its own links; nothing else is
granted. `allow` names the device features a player uses (encrypted media, fullscreen, picture in
picture) and no more, and `referrerPolicy="no-referrer"` keeps the note's address out of the
request. The frame is created **only** by the press: the card's button sets a state, and no iframe
exists in the document before that.

### 4. The card is the only mode this build draws

`AC-OE-006.9` wants two modes (a summary card and a direct preview) configurable at three levels.
This build has **one**: the card, which is the summary mode, and the press turns it into a direct
preview for that one video, for that one time. That is deliberate rather than unfinished: an
"always load immediately" mode is a setting whose whole effect is to undo the paragraph above,
and it should arrive when somebody asks for it, with the same explicitness this ADR asks of the
frame.

### 5. The editor draws the same card, and gives the address back

The live preview replaces the line with the **same** `VideoEmbed` component the reading surface
portals in — through the widget host that already exists for attachments and tables, so the
component keeps the application's providers. One component means the moment a video loads is
decided once; a second card drawn for the editor would be a second answer.

Putting the caret in the line brings the address back, which is not a special case: it is the
live-preview rule for every element (`ADR-0044`), and here the element is the whole line, because a
lone address *is* the line. Source mode shows the address and nothing else (`ADR-0044` §2).

## Consequences

* A note with a video address reads as a video, and opening it tells nobody. The claim is
  measurable and was measured: with the demo dataset, the entry drew its card with **zero
  iframes and zero third-party requests**, and pressing 「播放」 produced exactly **one** request —
  `https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ`.
* Nothing is fetched to *describe* the video: no title, no thumbnail, no oEmbed. The card says
  what the file says. A thumbnail is a request to the provider, which is the thing this ADR
  postpones until the reader asks, and a title would have to come from somewhere — and
  "somewhere" is the provider.
* The press is the card's own: an entry draws its whole face as a button, so the card stops the
  event from reaching it. The first version did not, and pressing play opened the entry instead —
  found by the browser probe rather than by a unit test, which is a reminder that this
  repository's two kinds of checking answer different questions.
* The editor draws the card too, so writing a note and reading it show the same thing, and the
  address is one caret away for editing. The second host was a rendering change rather than a
  policy one — which is why it lives in this ADR rather than in a new one: the decision is the
  same decision, applied to the other surface.
* Still open, and named: the second display mode and its settings (`AC-OE-006.9`), per-document
  overrides (`#+ATTR_…`), web-page link cards (`AC-OE-006.3`, which need a fetch before they can
  have a title), arbitrary iframes (`AC-OE-006.6`, a much larger security question), and making a
  bare address *inside* a sentence clickable, which changes what a sentence contains and belongs
  to the tokenizer rather than here.
* Measured honestly: this machine's Chromium made the request to `youtube-nocookie.com` and
  **never got a response**, so the player area stayed empty in the probe screenshots. What is
  proven here is the recognition, the card, the moment of the request and where it goes; whether
  a given machine can play YouTube is that machine's business.

## Alternatives considered

* **An iframe that loads with the page** (what most embed snippets do). One line of code, and it
  makes opening a note a network event — the thing this ADR exists to prevent.
* **A thumbnail with a play button over it** (the usual "card mode" look). The thumbnail *is* a
  request to `ytimg.com`, made on open, to a host the file does not name. If a reader wants one,
  the press can produce it as part of loading the player.
* **`youtube.com/embed/…`.** The ordinary host sets its cookies on load; the no-cookie host exists
  for exactly this case.
* **A regex over the line instead of a URL parse.** `notyoutube.com` and
  `example.com/?next=youtube.com/watch?v=…` are why the classifier parses the address and compares
  the host, the way `classifyLink` already refuses schemes nobody thought of.
* **Rendering the card from the editor too, in this change.** Two hosts for one rule is right, and
  the editor's host is a different kind of drawing: the live preview replaces text with widgets.
  Doing it here would have doubled the change and blurred what was being decided.
* **Sandboxing the player harder** (no `allow-same-origin`). A player does not run that way, and a
  sandbox strict enough to matter would show an error where a video was.

## Compliance

* `packages/orgdown-core/src/org/embeds.test.ts` — the four YouTube shapes; the frame is the
  no-cookie host while the address keeps its parameters; Vimeo, including the player host;
  lookalike hosts, wrong ids, non-URLs and non-`http(s)` schemes are refused; a line that is only
  the address (trailing space and all) is read, while an indented one, one inside a sentence and
  one written as `[[…][…]]` are not.
* `apps/web/src/shared/components/OrgText.test.tsx` — a lone address draws the card, the
  「播放前不会连网」 line and **no iframe**; pressing play produces a frame pointing at
  `youtube-nocookie.com`, with `sandbox` and `no-referrer` on it; an address inside a sentence
  stays exactly the text it was.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the editor draws the card for a line
  that is only an address (the widget stands for the address, so it is not also written beside
  it), and putting the caret in the line brings the source back and takes the card away; source
  mode shows the address and no card.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset, a real
  press through Chromium): the card drew with `figures: 1, iframes: 0` and **no** requests to
  YouTube; the press produced `iframes: 1` and exactly one request, to the no-cookie embed; the
  entry stayed open. The editor was measured the same way, with an address typed into a note:
  `card: 1, iframes: 0, addressAsSource: false` and no third-party requests, and with the caret on
  the line `card: 0, addressAsSource: true`. Screenshots of each state.
* `pnpm verify` — the whole gate.
