# ADR-0333: Slow Documents Show Their Shape

* **Status**: Accepted
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/pages/NoteSurfacePage.tsx`,
  `apps/web/src/shared/components/layouts/DocumentOpeningSkeleton.tsx`,
  `apps/web/src/entities/note/api/note-repository.ts`

## Context

Opening a note is a file read followed by the synchronous construction of the
editor. Small notes finish in the same interaction that asked for them, but a
large Org file can leave the content card empty long enough for the window to
look broken. The window chrome, tabs and rail are already usable; only the
document has nothing to show yet.

A spinner in the middle of the card would say that something is happening but
not what will appear. A progress bar would be a guess, because the carrier does
not report progress and the expensive work has no stable unit to count. Blank
screen is worse: it is indistinguishable from a failed read.

## Decision

### 1. Delay the feedback, not the work

The file read starts immediately. A placeholder may appear only after the read
has stayed pending for 120 milliseconds. A note that is ready before that
deadline reaches the editor exactly as quickly as it did before the placeholder
existed, and no skeleton frame is painted. The timer is cancelled when the note
arrives.

### 2. The placeholder has the document's shape

The content card shows a title bar and a small set of body rows with the same
computed body line height as the editor. The line height comes from the shared
body-line measurement (`ADR-0332`), so the skeleton and the real document share
one rhythm instead of two hard-coded approximations.

The placeholder lives inside the reading column and keeps the note sheet's
rules. The window frame, tab strip and rail stay live and unchanged; loading is
a state of the document, not of the window.

### 3. A long wait is named, not measured

After 800 milliseconds the placeholder adds `正在打开文稿…`, announced as a
status. The interface never shows a percentage or a progress bar: neither the
carrier nor the editor has an honest unit to report. The text says what is
happening, and nothing implies that it knows when the read will finish.

### 4. No second loading path for a refresh

The placeholder belongs to the first read of a note. A refresh that already has
content keeps that content; replacing an open document with a skeleton would
throw away the reader's position to announce work they did not ask to watch.

### 5. An address owns its page instance

The note surface keys the page by slug. Without that identity, moving from one
open note to another reuses the previous request's data under the new address:
the old document stays on screen until the next file arrives, and the
placeholder never appears because the page does not believe it is opening
anything. A new address starts with its own read state, which is also a new
reading position.

### 6. A provisional carrier is not an answer

The workspace provider starts on an empty in-memory carrier while it resolves
the real workspace. A `null` read from that carrier means "the workspace is not
here yet", not "this note does not exist". The page remembers which repository
produced the visible result and keeps the opening state until that repository
has answered. Only a `null` from the current, settled carrier may show the
missing-note action or close the tab.

The compatibility read in `note-repository.ts` is part of the same promise: a
stable bundle id may still point at a legacy flat file, so a legitimate note
must be found before the page can decide that it is absent.

## Consequences

* Fast notes keep the direct path and never flash a placeholder.
* Slow notes show a document-shaped surface whose leading already matches the
  editor, so the content does not jump when it replaces the skeleton.
* Users can still use the rail, tabs and window controls while a document opens.
* Switching notes no longer leaves the previous document under the new address
  while the next file is read.
* The skeleton is a visual estimate of a document, not a preview of its text.
  It says "a document is coming", not "this is what the document says".
* An empty content card is no longer the only answer to a read that takes longer
  than one frame.

## Alternatives considered

* **A centred spinner.** Rejected: it replaces the document's shape with a
  generic signal and makes the card feel like a modal.
* **A determinate progress bar.** Rejected: the carrier does not report
  progress, so the number would be invented.
* **Rendering the raw source before the editor is ready.** Rejected: the page
  would show one typography and then replace it with another, which is a larger
  visual jump than waiting for the editor's first frame.
* **Delaying the read to make the skeleton predictable.** Rejected: feedback
  must never make a fast note slower.
