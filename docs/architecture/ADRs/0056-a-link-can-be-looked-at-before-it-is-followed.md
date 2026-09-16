# ADR-0056: A Link Can Be Looked at Before It Is Followed

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/link-preview/`,
  `entities/journal-entry/api/journal-repository.ts` (`documentById`),
  `shared/components/{OrgText,layouts/Layout}.tsx`,
  `features/org-editor/{ui/link-label-widget.ts,ui/OrgEditor.tsx,model/{live-preview,editor-extensions}.ts}`);
  `F-OE-009`; `ADR-0002` (the file is the truth), `ADR-0044`/`ADR-0046` (the two surfaces),
  `ADR-0055` (the writing and the reading are the same text); `docs/design-system.md` §7

## Context

`F-OE-009` made references work in both directions: a link opens its target, and a note lists
what points at it. What was still missing is the thing people do most with a link: **look at
where it goes before deciding to go there**. Following a reference leaves the page you were
reading, and coming back means finding your place again — which is why the act of checking is
cheaper than the act of navigating, or nobody checks.

Obsidian solved this with its Page preview core plugin, and its own help states the rule,
including the part that is easy to get wrong (R39):

> Page preview … lets you preview a page when you hover the cursor over an internal link,
> without needing to navigate to that page. … **To preview a page while in Editing view, press
> `Ctrl` (or `Cmd` on macOS) while hovering the cursor over the link.**

Reading takes no modifier, because nothing is being typed. Editing does, because a modifier-free
hover in an editor is how you move the caret around.

## Decision

### 1. One layer, one attribute

`features/link-preview/components/LinkPreviewLayer.tsx` is mounted once, beside the window's
other furniture (`Layout.tsx`), and finds links by `data-org-link="<reference>"`. Surfaces do not
hand it handlers and do not know it exists: `OrgText` puts the attribute on the links it draws
and the editor's link widget puts it on its label, and every other surface — the timeline, a
note, a chat answer — gets previews for free.

The alternative, a handler threaded through every renderer, would have made "can I preview this"
a decision of each component rather than a property of a link.

### 2. Reading previews on hover; editing needs the modifier

The layer asks which surface a link belongs to through `data-org-surface="editor"`, which the
editor sets on its content element. A link in an editor shows nothing until `Ctrl`/`Cmd` is held
— arriving with it held, or pressing it while the pointer is already on the link, which is the
same request made in the other order. Letting go puts the preview away: the modifier was the
whole reason it was there (R39).

### 3. The preview is the reading surface

The body is drawn by `OrgText`, the same renderer a note is read with, so a preview cannot show a
document that looks like something the note is not. The card adds what a reader needs to identify
it — 「笔记」, or 「日记 · 2026-09-14」 — and the document's own title.

One case needs a rule of its own: a note's title is a `#+TITLE:` keyword and never appears in its
body, but **an entry's title is its own first line**. Drawing the card's title and then the
opening line underneath would say the same sentence twice, so `excerptOf` drops the opening line
when it is the title.

### 4. A preview is bounded, and says when it was cut

Twelve lines or 480 characters, whichever comes first, then 「……后面还有。」. A preview answers
"is this the note I meant" and stops being useful once it is longer than the space it floats
over. The cap on characters is what keeps one enormous paragraph from filling the card.

### 5. Where it goes is a pure function

`placePreview` takes the link's rectangle, the card's measured size and the window, and returns a
position: below the link by default — that is where the eye leaves a line — above it when there
is no room, and pulled back inside the window at the edges. It is separate from the component so
that "where does this go" can be checked without a browser, which is the part that has edge
cases.

### 6. It is a mouse convenience, and says so

The card carries no control: it is `aria-hidden`, and the link under it is the accessible way to
the same document. Announcing a second copy of a document to a screen reader, with no way to
reach it from the keyboard, would be noise rather than access.

### 7. What ends a preview

Every way the pointer can stop asking: leaving the link (with a grace period, so travelling
*into* the card is not leaving), scrolling or resizing the page out from under it, `Escape`,
letting go of the modifier that opened it, and clicking the card — which follows the link.

A reference to a document that no longer exists shows nothing. A stale link is a fact about
somebody's workspace, not an error to report.

### 8. Reading one document is a repository question, not a layer's business

`JournalRepository.documentById(kind, id)` answers it, over the same cached snapshot the link
graph is built from: both families, one read, and the second question about the same workspace
costs nothing. The preview layer never touches storage.

## Consequences

* `docs/design/obsidian-alignment.md` §6.3 loses its second row: hover preview was the most
  Obsidian-like interaction left in `L5`, and it is landed.
* Two attributes are now a contract between surfaces and the layer (`data-org-link`,
  `data-org-surface="editor"`). They are documented where they are read, because a surface that
  forgets one silently loses previews rather than failing.
* The editor's `PreviewSpan` for a link grew a `reference`, because once the brackets are hidden
  the drawn label is the only place that still knows where the link goes.
* A preview reads one more document per hover. On a local workspace that is a file read the
  snapshot has usually already done; on a huge workspace it is one document, not all of them.
* The reading surface still draws its own Org syntax (heading stars, `:PROPERTIES:`) inside the
  card exactly as it does on the page. That is honest, and it is also the next thing worth
  fixing: the reading view should read as writing.

## Alternatives considered

* **A hover handler on every link.** The renderer would need a callback, every caller would pass
  it, and a surface that forgot would be a link that silently has no preview.
* **Prefetch every link on a page.** A note with forty references would read forty documents to
  show one, and the ones nobody hovered would be read for nothing.
* **Render the target as plain text.** Cheap, and it would disagree with the reading surface
  about what a table, a quote or an emphasis looks like — the disagreement `ADR-0046` and
  `ADR-0055` were spent removing.
* **Preview in the editor without a modifier.** Faster to discover, and it would fire every time
  the pointer crossed a link while the user was moving the caret — which, in an editor, is all
  the time.
* **A preview that can be edited in place.** That is a second editor with its own history for a
  document that is not open; it belongs to a future decision about editing two documents at once.

## Compliance

* `apps/web/src/features/link-preview/model/preview.test.ts` — only our own `orgdown://`
  references are previewable (a section is not a target; a web link and a deleted name are not
  targets); the excerpt starts at the first written line, stops at twelve lines or 480
  characters, does not count a trailing blank line as "more", and does not repeat an entry's
  title as its opening line; placement goes below, goes above when the window has no room, is
  clamped at the edges, and never starts above the top.
* `apps/web/src/features/link-preview/components/LinkPreviewLayer.test.tsx` — a hover shows the
  target after the delay and not before; an entry says which day it was written; a link in the
  editor waits for the modifier and goes away when it is released; leaving the link hides the
  card and travelling into it does not; a reference to a document that is gone shows nothing.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — one note by slug and one
  entry by id, with the note's body as its text and the entry's first line as its label, and
  `null` for a name nothing has.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — a written internal link carries
  its reference into the drawn label; a web link carries none.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): hovering
  `[[orgdown://note/周回顾][周回顾]]` in the reading view shows the card with 「笔记」, the title
  and the rendered body; the same link in the editor shows nothing until `Meta` is held and takes
  the card away when it is released.
* `pnpm verify` — the whole gate.
