# ADR-0080: A Note Takes Attachments the Way the Capture Box Does

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/attachment-paste/hooks/{use-attachment-store,use-attachment-paste}.ts`,
  `shared/lib/text/insert-at-caret.ts`, `features/voice-capture/hooks/use-voice-recording.ts`,
  `pages/NotePage.tsx`); `F-CI-002` US1 AC4, `F-CI-005` US1/2; `ADR-0012` §6 (a capture lands
  in the file, and the file is the truth), `ADR-0044` (the editing surface), `ADR-0045` (a
  widget is a view of the file), `ADR-0060` (the caret is where the writer is); R44 (the
  reference outliner writes media into the document)

## Context

Pasting a screenshot into the **capture box** has worked since `F-CI-002`: `useAttachmentPaste`
stores the file as an attachment, writes `[[file:journal/attachments/…][Screenshot.png]]` where
the caret is, and the entry draws it. Recording a voice note works the same way in the same
place (`F-CI-005`).

The **note editor** had neither. It could *draw* an attachment — `OrgEditor` takes
`renderAttachment` and `NotePage` hands it `AttachmentMedia` — but there was no way to put one
there except typing `[[file:…]]` from memory and finding the path by hand. Both halves of
`F-DP-006`'s sibling features named the gap: `F-CI-002` US1 AC4 is "paste media", and `F-CI-005`
listed "录音按钮在…笔记编辑器中的副本" as not done.

The two paths are not the same shape. The capture box holds its own draft: it can rewrite a
string. The note editor holds a `CodeMirror` document that owns the caret, the selection, the
undo history and the rendering — a caller must not hand it a new document value (`ADR-0060`,
`OrgEditorHandle.replaceRange`). And the *editor* also has a paste handler of its own, which
would paste whatever text accompanies a pasted file.

## Decision

### 1. One place stores attachments; the callers say where the links go

Storing moves into `useAttachmentStore` — size limit, extension rule, "write the file before the
link exists", and the link's label (the file's own name) live in exactly one function. It
answers with **links**, not with a rewritten string, because the two callers need different
things:

* the capture box (`useAttachmentPaste`) puts them into the draft at the caret with
  `insertAtCaret`;
* the note editor hands them to `replaceRange`, which writes them at the caret and keeps the
  undo history intact.

The spacing rule between a link and the words around it is one function too (`spacedSnippet`):
a link glued to a word is not a link in Org, and two implementations of that would eventually
disagree at the edges.

### 2. The note's paste is captured before the editor sees it

`NotePage` handles paste on the **capture** phase, above CodeMirror's own handler. This is not
an implementation detail: CodeMirror's paste handler inserts whatever text the clipboard
carries, and several platforms put a *file name* there — handled second, a pasted screenshot
would leave both the name and the link in the document. Handled first, the event is
`preventDefault()`ed and the editor never sees it.

A paste that carries **no files** is left alone: that is a text paste, and it stays the
browser's and the editor's business.

### 3. Recording is a button beside the document, and it lands at the caret

The note page's action row gains a microphone, in the same place and with the same states as
the capture box's (`aria-pressed`, the error tint while recording, the mic released when the
recording stops). It is offered **only while writing** — a recording is an insertion, and a
document being read has no caret — and only where the browser can record at all.

The recording is stored and linked exactly like a pasted file: recording, pasting and dragging
are three doors into one room, and none of them is a special case of the document.

### 4. Where the file goes

Attachments still land in `journal/attachments/` through the attachment repository — the
carrier's business, unchanged (`ADR-0012` §6, `F-CI-002`). Nothing about the note's location
decides where its media lives, so a note can be moved and its pictures follow.

## Consequences

* A note can take a screenshot, a recording or a PDF the way an entry can, and the reading
  surface already draws it (`ADR-0045`): the editor's widget and the reader's renderer are the
  same component.
* `useAttachmentPaste` keeps its contract, so the capture box is unaffected — the composer's
  own tests still pass, which is what proves the refactor was a refactor.
* The insert is one undo step in the editor, because it goes through `replaceRange` rather than
  through a new document value.
* Drag-and-drop **into a note** is still not done (`F-CI-003` covers files dropped on the Inbox),
  and neither is the recorder inside the global capture window. This record names both rather
  than implying they came along.
* A pasted file that is too large or of a type we do not store is ignored silently, as it always
  has been in the capture box. That is a gap in both places now, and it is one decision to make
  later rather than two.

## Alternatives considered

* **Put the paste handler inside `OrgEditor`.** The editor would then need the workspace's
  attachment repository — a provider call inside a component that is deliberately about text —
  and every host of the editor would inherit a storage rule it may not want. The host decides
  what its surface accepts; the editor keeps owning the text.
* **Teach the editor about `onPasteCapture` in its extension list.** The same rule, one layer
  deeper, with the same provider problem.
* **Give `replaceRange` the whole text.** A new value would throw away the caret, the selection
  and the undo history — the reason the handle exists.
* **Let CodeMirror paste the text and then insert the link too.** Two edits for one act, one of
  them a file name the user did not ask for.
* **A separate "insert attachment" dialog.** A dialog for something the clipboard already
  carries: a paste is the gesture people already have.
* **Recording into a note from the header while reading.** Reading has no caret, and inserting
  into a document nobody is editing is a write the user cannot see landing.

## Compliance

* `apps/web/src/shared/lib/text/insert-at-caret.test.ts` — `spacedSnippet` separates a snippet
  from the words around it, adds nothing at whitespace or an edge, and `insertAtCaret` still
  produces the same results it did before the extraction.
* `apps/web/src/pages/NotePage.test.tsx` — a pasted picture is stored and linked where the caret
  is (`[[file:journal/attachments/…][shot.png]]`); a paste carrying no files is left to the
  editor, which pastes the text; pressing 录音 then 结束录音 stores the recording, links it
  (`[[file:…][voice.webm]]`) and releases the microphone.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` — the capture box's paste and
  recording behaviour is unchanged by the shared store.
* `pnpm verify` — the whole gate.
