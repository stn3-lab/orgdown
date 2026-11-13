# ADR-0291: An Entry Is Always the Editor

* **Status**: Accepted, revised by ADR-0345
* **Date**: 2026-10-31
* **Deciders**: OrgDown product owner and maintainers (raised in use: a record
  changed shape when clicked, and writing it needed a mode and a save key)
* **Amends**: `ADR-0289` §4 — the primitives it added are now used by the
  journal itself, so an entry no longer chooses between two surfaces
* **Scope**: `apps/web/src/widgets/journal-stream/EntrySurface.tsx`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/widgets/journal-stream/model/entry-flush.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/pages/JournalPage.tsx`,
  `scripts/journal-entry-editing-probe.mjs`

## Context

A note became one surface when `ADR-0289` removed its reading mode, but the
journal kept the older shape: a record was drawn by `OrgText`, and clicking it
replaced that reading with an `OrgEditor`. Even with one face on both sides the
swap still meant a mode — a click that only opened a field, a save key that had
to be remembered, and a component that changed under the writer.

The journal is the place where writing is most immediate: a thought is captured
and corrected while it is still the thought. Asking for a mode there costs more
than it does in a long document, because the record is short and the correction
is usually one word.

The obstacle was cost. Sixty records do not want sixty CodeMirror views, and a
view that is built while the writer is typing somewhere else can steal the
caret, the save, or the scroll position.

## Decision

### 1. Near the window, the text is the editor; far away it is the same text

There is no reading mode. `EntrySurface` mounts `OrgEditor` for entries within
800px of the viewport and releases it beyond 1600px; between those two edges
nothing changes, so a row on the boundary is not rebuilt on every scroll tick.
An entry that is being written in, or holds text the file has not seen, is never
released. An entry that is not mounted shows the same text through
`DocumentText`, which is the reading renderer — not a second editor and not a
summary.

Clicking the reading opens the editor **under the pointer**: `focusAtPoint` asks
CodeMirror for the offset at the click's coordinates rather than dropping the
caret at the start of the entry.

The budget is part of the decision: the document holds no more editors than the
entries a viewport could reach, plus two.

Swapping a reading for an editor can change that entry's height by a few pixels.
Correcting only the row that swapped does not protect the rest of the stream:
when the swap happens above the reader, every record below it moves. The page
therefore marks the record at 42% of the viewport before a batch of swaps and
restores that record's screen offset after React commits the batch. The mark is
the record whose box crosses the line, including a tall record that began above
it. The mark is coalesced across the commit, then re-baselined for every later
size change while CodeMirror finishes its own measurements. A
`ResizeObserver` owns that convergence rather than a fixed number of animation
frames: a long entry can finish measuring after an arbitrary frame, and
correcting only the first three frames showed up as a visible jump. It watches
the stream and each entry row, because simultaneous swaps can change the
stream's total height by zero while still moving a row under the reader.
CodeMirror can also measure in an animation frame after the stream's observer.
The editor therefore reports the end of a geometry change as well; the journal
restores its mark there, after CodeMirror's own scroll correction and before
the frame paints.

A later IntersectionObserver batch starts a fresh mark at the reading line
instead of reusing an old one. The reader may have scrolled through several
records while the previous editor settled; holding that old row would stabilize
the wrong part of the document. The mark stays armed for as long as the reader
is away from the live end, rather than expiring after a quiet period: a block
can remain off screen while CodeMirror refines an estimate above it, then become
real seconds later. Scroll refreshes the mark to the line currently under the
reader, so a late change is corrected against the sentence being read rather
than a record the reader has already passed. Environments without
`ResizeObserver` retain a twelve-frame fallback. Several entries mounting
together therefore produce one anchored correction rather than a tug of war
over `scrollTop`. Reader travel during the batch is preserved. This is
journal-specific: at the live end the page still pins to the bottom instead of
holding a reading anchor.

The reading and the editor also share the folded shape of source drawers. The
editor normally draws a `:LOGBOOK:` or another non-property drawer as one source
chip; if the reading expanded those lines, the same entry could lose dozens of
pixels when it crossed into the editor. `DocumentText` therefore takes the
compact source option for streamed entries, and both surfaces use the source
chip's measurements. A drawer that is folded in the editor is folded in the
reading too, so the swap only has to correct the small line-measurement delta.

### 2. The entry writes itself

Typing rests for half a second and writes. Leaving the entry writes at once, and
so do `pagehide`, a hidden page, entering selection mode, and the unmount that a
route change causes. `Cmd/Ctrl+Enter` still writes immediately; it is no longer
the way the file changes.

Writes leave one at a time through a queue. A write that would put text the file
already holds does nothing, so the same sentence cannot land twice and become
two undo steps. A failed write keeps the text, says so on the card, and offers a
retry; nothing retries itself.

Emptying an entry is not a write. The card says the entry is empty and offers the
delete, because an empty record is a record nobody meant to keep, and a blank
line in the journal is worse than a question.

`JournalPage` folds a finished write into its own copy of that one entry instead
of re-reading the journal. The derived snapshot — tags, backlinks, related
records — follows after 1.5 seconds of quiet, so what the writer is looking at
does not blink. A page action that must read the files (capturing from the
composer, a move, a promotion, a delete) asks every mounted entry to finish
writing first (`entry-flush.ts`).

### 3. Choosing a record is not writing it

Selection mode is a state of the card, not a mode of the surface. Entering it
writes what is pending, then the entry is drawn as a read-only reading and the
whole card is the choice. There is no overlay swallowing clicks: the reading has
no editor to focus, no checkbox to toggle and no tag to follow, so a click can
only mean "this one".

### 4. The two undo layers stay two

Inside an entry, `Cmd/Ctrl+Z` is CodeMirror's history: keystrokes. Outside it,
the workspace's history is the file's history, and one completed write is one
step. Text replaced from outside is adopted when nobody is typing; while the
writer is in the entry, their text wins until it is written.

### 5. A tag is still a way to search

The reading surface draws a tag as a button. The editor draws text, so
`OrgEditor` resolves the token under an ordinary click and hands the caller the
spelling the file contains (`#work`, or `:work:` in a headline). The promise
that clicking a tag in the journal searches for it survives the removal of the
reading mode.

## Consequences

* A record has one surface, one face and one save path; clicking it puts the
  caret where it was clicked rather than changing what it is.
* An entry far down a long journal costs a reading, not an editor. The number of
  editors in the document is bounded by the viewport, not by the number of
  records.
* A save can happen without the writer asking, so an entry can be written while
  the page holds the record in a stale copy. Folding the write into the page's
  copy and refreshing derived data on idle is what keeps the two in step.
* The reading and the editor are still different DOM trees, so a swap can change
  an entry's height by a few pixels. The page holds a visible entry still across
  a batch of swaps, instead of moving every record below the swapped row.
* A drawer is not a different amount of document depending on whether it is
  being read or edited: both surfaces draw its folded source chip before the
  caret enters it.
* An entry made only of a heading does not inherit the standalone editor's
  three-rem caret target. Both renderers use the same zero minimum height.
* The height floor used while CodeMirror makes its first measurement applies
  only when a reading becomes an editor. A reading is synchronous, so carrying
  an editor floor into it and releasing that floor three frames later would make
  a correct height change arrive as a second, delayed scroll jump.
* A reader parked at the live end stays there while entries mount around them.
  The page treats only a gesture — a wheel, a finger, the scrollbar itself, or a
  page key — as moving the column, because the mount swap and the browser's own
  corrections also emit scroll events. Scroll anchoring is off in the content
  column (`ContentCardViewport`): it moves the column after the page has placed
  it, which is the same correction read backwards.
* A failing disk or a denied write shows on the card rather than closing the
  editor; the text is never discarded on failure.
* Selection mode no longer offers a tag search or a checkbox toggle inside the
  chosen record. Choosing is the one thing that card means while it is a choice.
* The journal's own probes ask about `.cm-editor` counts and file contents; a
  regression that mounts every record, or that stops writing without a key, now
  fails a measurement rather than a look.

## Alternatives considered

* **Keep the reading and the editor, and only unify their face.** That was
  `ADR-0289`, and it left the mode in place: the click still changed the
  component, and the save key still existed. The record is where the mode was
  most expensive.
* **Mount an editor for every entry.** Simple and wrong: sixty views on a page
  that is mostly read, and every one of them a candidate for a caret it did not
  ask for.
* **Unmount an entry as soon as it leaves the viewport.** A record that sits on
  the boundary would be built and destroyed on every scroll tick, losing the
  focus ring, the selection and the undo history exactly when the reader is
  near it. Two margins are the cheaper answer.
* **Save on every keystroke.** A write per character is a file operation per
  character, and it makes the workspace's history unusable as a history.
* **Keep the full reload after each save.** It replaces every card under the
  reader and hands the entry being written a copy from before the keystroke.
* **Intercept clicks with an overlay in selection mode.** It hides the text it
  is meant to let the reader choose, and it is the same mechanism that made the
  old reading a mode.
