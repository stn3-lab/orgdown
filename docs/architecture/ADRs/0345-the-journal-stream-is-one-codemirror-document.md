# ADR-0345: The Journal Stream Is One CodeMirror Document Over Many Files

* **Status**: Accepted, revised by ADR-0346 and ADR-0347
* **Date**: 2026-11-12
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0291` §1, §4 and `ADR-0343` §3
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/EntrySurface.tsx`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/widgets/journal-stream/JournalStreamEditor.tsx`,
  `apps/web/src/widgets/journal-stream/model/journal-stream-document.ts`,
  `apps/web/src/widgets/journal-stream/model/use-entry-swap-anchor.ts`,
  `apps/web/src/shared/components/layouts/ContentCardViewport.tsx`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`

## Context

The journal is visually one continuous writing surface, but it was implemented
as a page-level scroller containing one independently scrolled editor per
nearby entry. Each editor measured its own document after mounting and a long
entry could keep changing its own height as CodeMirror refined its line-height
estimates. The page then corrected the outer `scrollTop` to keep a reading line
still.

Those are three layout owners for one gesture:

1. the content-card viewport owns scrolling;
2. each `EntrySurface` owns an editor height map;
3. `useEntrySwapAnchor` writes the viewport back after a height estimate
   changes.

The correction necessarily races with the next wheel event and the next
CodeMirror measurement. Measurements taken on the long journal entry in
`journal/2026/2026-07-27.org` showed a reading height of about 2552px and an
editor height growing from about 2631px to 2657px. That is a real 79-105px
height difference, not a subpixel swap. Wheel input was also observed to move
the outer scroll position by less than the requested distance while the anchor
compensated in the opposite direction and `scrollHeight` continued to grow.

The previous work made the anchor increasingly reactive: source-line ids,
per-row `ResizeObserver`s, layout callbacks from CodeMirror and a continuously
armed mark. Those changes reduced visible jumps but could not remove the
competing ownership at the centre of the design.

## Decision

### 1. One editor owns the normal journal stream

The normal journal stream is one CodeMirror `EditorView`. CodeMirror owns:

* the in-memory combined Org document;
* the one scroll container and its height map;
* selection, caret movement and native undo;
* viewport rendering and long-document measurement.

Entries remain logical records. They are not independent CodeMirror views and
do not perform boundary hand-off. Arrow keys, selection and undo cross an entry
boundary as ordinary document operations.

This decision applies to the normal writing stream. Search results, selection
mode and other result-shaped views may retain an existing read-only renderer
because they do not claim to be one continuous editable document.

### 2. A range, not a second file, makes an entry

The composed document is an in-memory view; it is not written to disk as one
file. Every segment carries:

* entry id;
* bucket path and source `JournalEntryRef`;
* the entry's global document range;
* the entry's local content range;
* the entry's original headline level and display metadata.

The composition is a sequence of the existing `entryAsDocument` values
separated by blank lines. `contentFromEntryDocument` remains the inverse used
before a write.

CodeMirror positions are mapped through each transaction. A change inside one
entry deliberately dirties only that entry. A change spanning several segments
is resolved into the resulting segment contents before saving; a transaction
may therefore write more than one bucket, but the editor never rolls itself
back because one file operation is slower than another.

### 3. Presentation stays above the one document

Day headings, clock labels, record markers, hover controls and other navigation
are CodeMirror decorations or native gutter content. They are not source lines
and do not create file content. Date and time must not be inserted as block
widgets. Tables, images, attachments, drawers and Org blocks remain their
existing widgets, now measured by the one editor that owns the scroll.

The combined document keeps Org's authored blank lines. The stream does not add
another visual blank-line system on top of them. Entry metadata and the composer
continue to use the product's established visual language.

### 4. Older history is inserted without re-anchoring the page

Loading an older bucket inserts text above the current document. The host
composes the next document and dispatches one insertion with
`preserveViewport: true`; CodeMirror maps the viewport through that transaction.
It does not calculate a replacement `scrollTop` from React row geometry.

The same rule applies to any external update that can be expressed as a text
change. External file content is adopted only when the affected range is not
dirty; while the writer has unsaved text in that range, the writer's text wins
and that text remains queued for the entry's next write.

### 5. Saving remains per entry and per bucket

The editor emits immediate change ranges in addition to the settled
`onChange` snapshot. The journal host maps those ranges onto segments and keeps
one dirty value per entry. Each dirty entry enters its bucket's existing save
queue after the normal idle delay. Leaving the stream, `pagehide`, a hidden page
and unmount flush the queue.

This preserves file ownership:

* a journal bucket remains the durable source of truth;
* one entry change does not rewrite unrelated buckets;
* an external editor can still change one bucket without invalidating the whole
  composed document;
* failure remains visible as a stream status rather than silently discarding
  the editor's text.

### 6. Undo has two explicitly different layers

Inside the live stream, `Cmd/Ctrl+Z` is CodeMirror history: it reverses editing
transactions immediately. A completed disk write is still a workspace history
step and may be reverted by the repository history command. The first is the
writing gesture; the second is persistence. The interface must not describe the
two as the same history.

### 7. The old swap machinery cannot return to the normal stream

The normal stream bypasses `EntrySurface` near/far editor swapping,
`surfaceFloor`, the journal `overflow-anchor: none` workaround and
`useEntrySwapAnchor`. Those paths remain only for search results and selection
mode, which are result-shaped views rather than the continuous writing surface.
They must not be re-enabled for the normal journal.

## Consequences

### Positive

* A wheel gesture has one owner, so text movement follows input continuously.
* A long entry is measured once by the editor that contains it; there is no
  outer page height correction to race.
* Caret, selection and undo are continuous across records.
* Older history can be inserted with CodeMirror's own scroll snapshot instead of
  a custom reading-line anchor.
* The stream can keep its current visual grammar while losing a large amount of
  layout-compensation code.

### Negative

* The composed document can be large, so initial loading must remain progressive
  and the editor must not eagerly measure every entry's media.
* A transaction that spans entries requires range-to-file mapping rather than a
  single `update(ref, content)` call.
* A file changed by another program can conflict with one segment of the
  composed document; conflict handling is now range-scoped.
* The editor's immediate undo is not the same operation as undoing a completed
  file write.

## Alternatives considered

* **Keep one editor per entry and strengthen the outer scroll anchor.** Rejected:
  the observed height drift is 79-105px on a real long entry, and the anchor
  writes `scrollTop` during the same gesture that is trying to move it.
* **Render every entry as a reading and open a single editor only on click.**
  Rejected: it reintroduces a mode and makes the stream's continuity false at
  the first click.
* **Use one CodeMirror document and one file for the whole stream.** Rejected:
  the bucket layout and per-entry ownership are file-format decisions, not
  consequences of the in-memory editor. A single editor does not require a
  single file.
* **Keep the old anchor code as a fallback for the normal stream.** Rejected:
  two scrolling systems would make future behaviour depend on which path
  happened to mount.

## Compliance

* `journal-stream-document.ts` owns composition, segment ranges and change
  mapping.
* `JournalStreamEditor.tsx` owns the one CodeMirror surface and per-entry dirty
  values.
* `OrgEditor` exposes immediate document changes and a host extension slot; the
  journal supplies its day and moment decorations there.
* The normal stream does not mount `use-entry-swap-anchor.ts`; the remaining
  call site is limited to the result-shaped fallback renderer.
* `journal-stream-document.test.ts` covers range mapping and multi-entry writes.
* `JournalStreamEditor.test.tsx` covers continuous editing, save routing,
  older-entry insertion, reordering, removal, external rewrite and draft
  preservation.
* `JournalStreamEntryMenu.test.tsx` covers the copied reference shared by the
  menu and the rest of the application.
* Browser verification remains the acceptance gate for wheel continuity,
  progressive loading and long-entry measurement.
