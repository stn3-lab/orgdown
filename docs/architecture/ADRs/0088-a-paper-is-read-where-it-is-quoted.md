# ADR-0088: A Paper Is Read Where It Is Quoted

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/journal/attachments.ts`); `apps/web`
  (`entities/attachment/ui/AttachmentMedia.tsx`, `shared/components/OrgText.tsx`,
  `features/org-editor/model/live-preview.ts`); `F-OE-006` US-OE-006.1, `F-CI-002`;
  `ADR-0050` (one switch for what the network may read), `ADR-0044` (live preview), `ADR-0085`
  (what the exports do with the same links)

## Context

PDFs have been accepted as attachments since `F-CI-002`: the clipboard rule stores
`application/pdf`, a drop of a paper makes an entry, the folder importer copies `.pdf` files and
rewrites the links. And then the application showed **nothing** for them.

Two statements, written down in different places, had added up to that:

* `mediaKindOf` knew three kinds — image, audio, video — and core's own test said the rest out
  loud: *"A PDF is an attachment too; it just is not something we render inline."*
* `useOpenLink` returns early for a `file:` link, with the reason *"where it can be shown it is
  shown in place"* — true for a picture, and false for a paper, which was therefore a link that
  looked like a link and did nothing.

`F-OE-006` US-OE-006.1 asks for exactly the missing half: a paper should be readable **where it
is quoted**, because the reason to keep a reference in the workspace is to read it next to the
writing it belongs to.

## Decision

### 1. A PDF is a kind of attachment a note can draw

`mediaKindOf` gains a fourth kind, `pdf`, from the extension (`.pdf`) and from the media type
(`application/pdf`, which is how a paper with no extension in its name still reads as a
document). Everything that asks the question — the reading surface, the editor's live preview,
the journal card — gets the new answer by asking the same function, which is why the change is
one line in core and three consumers that already existed.

### 2. The viewer is the browser's own, over the workspace's bytes

`AttachmentMedia` draws the file in an `iframe` over the blob URL, exactly as it draws a picture
with an `img`:

* scrolling, zoom, text selection, find and print come from the platform's PDF viewer, which is
  what AC-OE-006.1's 直接预览 asks for — **no dependency and no second renderer**;
* nothing is fetched: the file is in the workspace, so this is the one embed with no policy
  question attached (`ADR-0050` is about reads the application makes of the *network*, and this
  is a read of a file the user already put here);
* the height is bounded (`70vh`, at most `46rem`), because a forty-page paper must not push the
  rest of the note off the screen; the viewer scrolls inside it;
* the caption keeps the **file's own name** beside the words the note used — a viewer shows
  pages, and which paper they belong to is the one thing it cannot say. The accessible name of
  the frame is the link's own label, so what a reader hears is what the author wrote.

### 3. What the exports do with the same link is unchanged, and stays stated

Word cannot carry a PDF as a picture and EPUB has no PDF content document, so both exports keep
writing the link (or its label) — `mediaKindOf(path) !== 'image'` already does the right thing,
and this record does not change it. The file travels with the workspace, not inside a book.

## Consequences

* `F-OE-006` US-OE-006.1's 直接预览 is met: a paper dropped on the inbox, pasted into a note or
  imported with a folder is readable in place, with the browser's own controls.
* The dead-link class is closed: a `file:` link the application cannot draw still shows its
  label (a `.docx`, a `.zip`), and one it can draw is drawn — the two cases were already
  distinguished, and the second had been empty.
* Still open in `F-OE-006`, and named rather than implied: the 摘要卡片 mode and the
  display-mode setting (AC-OE-006.1's second bullet, AC-OE-006.9), the video and web embeds
  (US2/US3/US6 — those *do* read the network, and the switch they would answer to is the one
  `ADR-0050` describes), embedding another note's block (US5), and a copy button on code blocks
  (AC-OE-006.4).
* An embedded viewer is a live element inside a document: it takes no part in the editor's text
  (the link is still one line in the file), which is the same relationship a picture has.

## Alternatives considered

* **`pdf.js`, or another renderer.** A large dependency and a second rendering engine, to
  reimplement scrolling, zoom and text selection that every browser already has.
* **Render the first page as an image, and link the rest.** Needs a renderer, and a preview of a
  paper that cannot be scrolled is a thumbnail pretending to be the document.
* **Open the PDF in a new tab instead.** Honest, and it loses the whole point: the comparison
  between the paper and the note is what the quote is for. (The viewer's own toolbar can still
  pop it out or print it.)
* **A card with the file name that opens on click** (AC-OE-006.1's 摘要卡片). A second display
  mode is a real request and a separate decision — with the display-mode setting it belongs to —
  and shipping the viewer first is the half that answers "where can I read this".
* **Leave PDFs as links and say so in the docs.** They were already a link that did nothing when
  clicked; a link nobody can follow is worse than the words, and the words were all that was left.

## Compliance

* `packages/orgdown-core/src/journal/attachments.test.ts` — `.pdf` is a kind; `application/pdf`
  is believed even with no extension; every other application type still leaves the decision to
  the name; the three media kinds are unchanged.
* `apps/web/src/entities/attachment/ui/AttachmentMedia.test.tsx` — a PDF becomes an `iframe`
  whose source is the workspace's bytes and whose accessible name is the link's label, with the
  file's own name under it; a file nobody can draw renders nothing.
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface hands a PDF to the
  attachment renderer instead of leaving the label as text.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — the editor offers a PDF as a
  media span and a `.docx` as a label.
* `apps/web/src/pages/NotePage.test.tsx` — a note quoting a paper shows the viewer in the reading
  surface, named by the note's own words, captioned with the file.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): a PDF dropped on the inbox makes an entry whose card contains an `iframe` with
  `title="paper.pdf"` and a `blob:` source 736px tall (the bound doing its work), captioned
  `paper.pdf · <stored name>.pdf`; the screenshot shows the browser's viewer with its page
  count, zoom, sidebar, download and print controls inside the entry.
* `pnpm verify` — the whole gate.
