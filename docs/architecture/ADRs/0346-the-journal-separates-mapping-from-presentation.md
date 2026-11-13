# ADR-0346: The Journal Separates Mapping From Presentation

* **Status**: Accepted
* **Date**: 2026-11-12
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0345` §3 and §7
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalStreamEditor.tsx`,
  `apps/web/src/widgets/journal-stream/JournalEditorSurface.tsx`,
  `apps/web/src/widgets/journal-stream/model/journal-virtual-document.ts`,
  `apps/web/src/widgets/journal-stream/model/use-journal-document-mapping.ts`,
  `apps/web/src/widgets/journal-stream/model/journal-stream-decorations.ts`

## Context

The journal has two facts that do not have the same shape:

1. Storage is a set of Org files containing one or more logical entries. A
   bucket is not a day, and one file can contain entries captured on several
   later days.
2. Writing is one continuous source document. Caret movement, selection, undo,
   search and scrolling must behave as they do in a note, without a second
   editor or a competing scroll owner.

The previous rendering added a separate timeline rail with its own scrollbar and
inserted day and clock block widgets into CodeMirror. The rail duplicated the
document's navigation, while the block widgets participated in CodeMirror's
height map. On a real file containing `2026-07-27T06:00` and
`2026-07-30T14:30`, the display could be ordered by file position rather than
capture time. A pointer could also visibly hit one row while CodeMirror resolved
the selection against another row.

## Decision

### 1. The mapping layer owns files and the reading order

`useJournalDocumentMapping` is the boundary between repository references and
the one editable document. It owns:

* ordering entries by `:CREATED:`;
* composing their Org source into one virtual document;
* stable entry and day ranges;
* mapping transaction ranges back to the affected files;
* dirty values, per-entry save queues and external rewrites.

The order is chronological, independent of bucket order and file row order.
Equal timestamps retain carrier order so the result is deterministic. The
continuous journal does not expose file-row move controls: moving a record in a
bucket cannot change its capture time.

The mapping layer does not know about gutters, scrolling, selection or the
appearance of a date.

### 2. The presentation layer owns one note-like editor

`JournalEditorSurface` and `OrgEditor` receive only:

* the initial virtual document text;
* a structural segment snapshot;
* editor settings and the ordinary note presentation props, including the
  shared `[[` link-completion menu and its keyboard handling.

The journal uses the same CodeMirror extension pipeline as a note. There is no
separate journal scroller, timeline sidebar, independent time navigation pane or
second editor. CodeMirror owns the only scroll container and height map.
The page toolbar does not repeat the current clock: the date and time already
travel with the source lines in the editor's gutter.

Presentation does not read repository paths and does not decide which file an
edit belongs to.

### 3. Dates and clocks live in a native gutter

The date and time ruler is a CodeMirror gutter, not a block widget. The first
entry of a day carries the date; every entry carries its local capture time.
Gutter markers move with their source lines and are outside the document text
and height map.

The date is drawn on an annotation line above the clock. It is positioned out
of flow so the clock remains on the entry's first source line without changing
CodeMirror's measured line height. Every entry is composed under the same
visual heading level; a bucket's stored heading depth is storage structure, not
a hierarchy the writer authored in the journal. Both labels start on the page
toolbar's left axis, and the writing starts after a fixed rail-and-inset
width. That keeps the clock-to-prose gap independent of the work card's width
without measuring lines or adding geometry to CodeMirror's height map. In the
compact page layout, the whole rail-plus-prose composition and the toolbar
stamp centre together after the composition reaches its measure.

The gutter's per-entry action button is an inline widget. It has no block height
and exists only as a hover/focus affordance. Date and time themselves remain
display-only.

This preserves the pointer-to-line correspondence: there is no inserted block
whose estimated height can disagree with its painted height.

### 4. Presentation positions are mapped through transactions

Structural snapshots change when entries are prepended, appended, removed or
reordered. The save boundary does not publish a React snapshot for every
keystroke.

Line attributes and gutter positions are therefore held in a CodeMirror
`StateField` and mapped through each transaction. Structural composition
reconfigures the host extension without remounting the editor. A fast typing
path does not force a full segment-map copy, and visual markers do not drift
after edits.

### 5. Progressive history keeps one viewport

Loading older entries inserts source above the current document with CodeMirror's
`preserveViewport` behavior. The journal does not calculate a replacement
`scrollTop` from a second column. Appending newly captured entries inserts at
the end of the same document.

External file changes are adopted only for clean entry ranges. A dirty entry
keeps the writer's text until its queued save completes.

## Consequences

### Positive

* A journal entry and a note now use one display and editing model.
* Capture-time ordering is testable in the model rather than inferred from DOM
  rows or bucket order.
* Scroll, caret and pointer behavior have one owner.
* There is no separate timeline scrollbar or competing rail viewport.
* Date and time labels remain visible in source order without changing the
  document.
* Editing one entry still writes only that entry's file.

### Negative

* Moving rows inside a bucket no longer changes the continuous journal's order.
  That operation belongs to file-shaped result views, not the timeline.
* A structural edit must reconfigure the host extension, while ordinary typing
  only maps positions.
* The gutter is narrower than a full timeline rail, so it favors scanning and
  source continuity over browsing titles.
* Loading many files still requires a progressive batch policy.

## Alternatives considered

* **Keep the timeline as a separately scrolling rail.** Rejected: it duplicates
  document navigation and introduces a second scrollbar, while the virtual
  document already carries the authoritative order.
* **Keep day and clock block widgets inside CodeMirror.** Rejected: they alter
  the height map and caused pointer-to-line disagreement.
* **Create a separate journal editor.** Rejected: it would fork the note
  editor's selection, folding, decoration and performance behavior.
* **Store the timeline in a generated journal file.** Rejected: bucket files
  remain the durable source of truth, and the virtual document is an in-memory
  projection.

## Compliance

* `journal-virtual-document.test.ts` covers cross-bucket ordering, same-bucket
  cross-day ordering, stable equal timestamps, day ranges and per-entry writes.
* `JournalStreamEditor.test.tsx` covers continuous editing, structural updates,
  persistence, external rewrites and gutter rendering.
* `JournalPage.test.tsx` verifies that the continuous journal has no card,
  second marker rail or file-row move controls.
* `JournalEditorSurface.tsx` does not import the repository or bucket types.
* `JournalPage.entry-links.test.tsx` verifies that linking to a note works on the
  same one-editor surface as an ordinary journal entry.
* `journal-stream-decorations.ts` uses a mapped `StateField` and a native gutter;
  it must not add day or time block widgets to the continuous stream.
