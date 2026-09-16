# ADR-0090: A File Dropped on a Note Lands in the Note

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`pages/NotePage.tsx`, `features/drag-and-drop/**`); `F-CI-002` US1
  AC4, `F-CI-003`; `ADR-0080` (a note takes attachments the way the capture box does),
  `ADR-0077` (a folder arrives with its pictures), `ADR-0088` (a paper is read where it is
  quoted), `ADR-0012` §6 (the file is written before a link to it exists)

## Context

Dragging a file onto the **timeline** has worked since `F-CI-003`: one entry per file, an
overlay that says what is about to happen, and the files stored as attachments. Pasting a file
into a note works, and so does recording one (`ADR-0080`).

The note page had no drop target at all, and a page with no drop target has a default: **the
browser opens the dropped file in the tab**. Everything unsaved in the note the reader was
writing goes with it. So the third door — paste, record, drop — did not merely lead nowhere; it
led *outside*, and the gesture people use most casually was the one that could destroy work.

## Decision

### 1. The whole note page is the target

Not just the editor: a file dropped anywhere on the document means "put it in this note". Two
reasons, and the second is the stronger one:

* it is what a reader means by the gesture — the page *is* the note;
* it is the only way to guarantee the browser's default never runs. A target that covers the
  text but not the header leaves a strip of page where dropping a paper navigates away from the
  note the paper was meant for.

### 2. The rule about what a drag carries is the one already written

`useFileDrop` (`F-CI-003`) is reused rather than reimplemented, including the part that is easy
to get wrong: **a drag that carries no files is left to the browser**, so dragging a sentence
inside the editor, or a link out of another tab, behaves exactly as it did before. The hook also
keeps the highlight from flickering as the pointer crosses child elements, which is why it is a
hook and not three inline handlers.

### 3. The file goes in the way a pasted one does

`insertAttachments` — the same function the paste handler and the record button call — stores
the file and inserts `[[file:…][name]]` **where the caret is**, through the editor's own
`replaceRange`, so it is one action and one `Cmd+Z` (`ADR-0080`, `ADR-0012` §6).

Where a freshly opened note has its caret is the top of the document, and that is where a file
dropped on it lands. This is stated rather than special-cased: "where the caret is" is a rule a
reader can predict, and a rule that moved with what was dropped would not be one.

### 4. Reading mode takes the drop too, and returns to the writing

A page being read has no caret, so a drop switches back to writing: the file is about to be
written into the document, and a reader who cannot see it arrive has to take it on trust. The
editor does not exist at the moment the drop arrives, so the files wait for it in a ref and are
written once it has mounted (effects run bottom-up, so the page's effect sees the editor).

### 5. A file the note will not take says so

The inbox already answers a dropped file it cannot store with one sentence (`F-CI-003`: "这些文件暂时不能收：只收图片、音频、视频与 PDF，单个不超过 25 MB。"). The note page now says the same
thing, in the same words, where the gesture happened — under the editor rather than as a
banner, because the file is about the line it was dropped on. A gesture that silently does
nothing leaves the reader wondering whether it worked at all.
### 6. The offer is said while the file is in the air

The same sentence shape the timeline uses, in this note's words: 「松手，就把它们放进这篇笔记」. A
drop that lands somewhere the reader did not intend is a drop they have to undo, and the moment
to prevent that is while they are still holding it.

## Consequences

* The three doors into a note — paste, record, drop — now all lead into the note, and the
  browser's destructive default is never reached.
* A paper dropped on a note is stored, linked and then **drawn**, because `ADR-0088` gave PDFs a
  viewer: the gesture ends with the document on screen rather than with a file name.
* Dropping **onto a particular line** is not addressed: the file lands at the caret, which is
  where a paste lands too. Nothing about the gesture says "this line" yet, and inventing a
  position from cursor coordinates would be a rule with no visible feedback.
* Text and markup drags are still the editor's own business, and dropping a file on the *notes
  list*, the *switcher* or the *rail* is unchanged: those are places, not documents.

## Alternatives considered

* **Only the editor accepts the drop.** Drops on the title, the header or the outline pane would
  still navigate away — the failure this record exists to remove, in a smaller window.
* **Accept the drop in reading mode without switching to writing.** The link would be inserted
  into a document the reader cannot see, at a caret they cannot see, and the only feedback would
  be silence.
* **Ask what to do with the dropped file** (attach it, open it, import it). A drop is a gesture,
  not a question; the dialog would arrive before the reader let go of the mouse.
* **Let the browser do what it does, and tell people not to drop files on notes.** The default is
  data loss, and a rule that says "do not use this gesture" is not a rule anybody reads.
* **Insert at the end of the document instead of at the caret.** A second rule for the same act,
  differing by which door it came through: pasting at the caret and dropping at the end would be
  two answers to "where does this go".

## Compliance

* `apps/web/src/pages/NotePage.test.tsx` — a file dropped on the page is stored and linked at the
  caret, and the offer appears while the file is in the air and goes when it lands; a drag
  carrying no files is **not** prevented (the editor keeps it); and a drop while the note is
  being read returns to the writing, with the link in the document that appears.
  A file the note will not take (over the size the workspaces take, or a type it does not store)
  answers with the inbox's own sentence rather than by doing nothing.
* `apps/web/src/features/drag-and-drop/model/dropped-files.test.ts` — the shared rules this
  reuses: what counts as a file drag, and how the file list is read.
* `apps/web/src/pages/JournalPage.attachments.test.tsx` — the timeline's own drop behaviour is
  unchanged by the note page joining in.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): `dragenter` with a PDF is taken by the page (`defaultPrevented: true`) and the offer
  「松手，就把它们放进这篇笔记」 is on screen; the `drop` is taken as well, and the note then begins
  with the viewer's own caption (`paper.pdf · <stored name>.pdf`) — the file was stored, linked
  and drawn, in the position the caret was in.
* `pnpm verify` — the whole gate.
