# ADR-0348: The Journal Keeps Time and Appending on One Axis

* **Status**: Accepted
* **Date**: 2026-11-14
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0271` §2 and `ADR-0346` §3
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`,
  `apps/web/src/widgets/journal-stream/model/journal-stream-decorations.ts`,
  `apps/web/src/shared/lib/date/format-captured-at.ts`,
  `apps/web/src/app/styles/index.css`

## Context

The continuous journal had settled on one CodeMirror document, but three
details around its edges still disagreed:

1. The source gutter placed the date above the clock instead of making the
   date belong to the source line and placing the clock underneath it.
2. The fixed reading stamp and the day gutter shared values, but their layout
   made the relationship hard to read when a date crossed a year boundary.
3. The composer was visually inline, yet it used the smaller `text-record`
   type and a different horizontal origin from the source it appends to.
4. Loading older history preserved the viewport correctly, but it inferred
   whether to continue from the new `scrollTop`. Prepending content deliberately
   moves that offset, so a reader who was still filling history could be left at
   an apparent stopping point.

## Decision

### 1. The day belongs to the source line

For the first record of a day, the native CodeMirror gutter draws the shared
day label on the record's first source line and the clock immediately beneath
it. Later records on the same day draw only their clock on the source line.

The date never creates a block widget and never expands the document's height
map. It remains a gutter annotation that travels with the line.

### 2. One date vocabulary

`formatJournalDayLabel()` and `formatJournalFocusStamp()` both call the same
calendar formatter. Today is `今天`; another day in the current year says
`7月4日 周六`; a day in another year says `2025年9月7日 周日`.

The fixed reading stamp is allowed to be shorter only by omitting the clock's
surrounding copy, never by using a different parse or date spelling.

### 3. History fills from intent, not from a transient offset

When a load starts within the top edge, the page remembers that the reader is
filling older history. After a prepend, CodeMirror maps the scroll snapshot to
the same visible record, so `scrollTop` can be far from zero even though the
reader is still at the old boundary. Continuation is therefore based on the
remembered intent, not on the post-prepend offset.

The fill stops when history is exhausted or when the reader explicitly moves
back toward the live end. A wheel or `PageUp`/`Home` at a real `scrollTop = 0`
also opens the next batch, because a browser emits no scroll event when it
cannot move.

### 4. The composer is a staged next row, not a separate form

The composer remains a textarea because it owns slash commands, link
completion, templates, attachments and voice capture that are not yet part of
the virtual document. It uses the same content face, font size and line height
as a journal entry, shares the date formatter, and starts on the exact same
text axis as CodeMirror.

This is the deliberate boundary for now: the author sees the next line of the
file, while the application keeps command and attachment transactions out of
the editable source until submit. A future append-inside-CodeMirror surface
must carry all of those interactions across before this row can be removed.

## Consequences

### Positive

* Date and clock read as one time rail without changing line geometry.
* A date from another year cannot become ambiguous between the gutter and the
  toolbar.
* Upward reading can continue through several batches without another gesture.
* Composer text and committed text have the same typographic rhythm and left
  edge.
* The preserve-viewport behavior remains, so loading history does not jump the
  reader.

### Negative

* History filling can load several bucket batches in one gesture when the reader
  has asked for the beginning.
* The composer remains a second input implementation until its command and
  attachment interactions are moved into the source editor.
* The gutter's two-line day label needs a small vertical offset from the
  text baseline rather than changing the document's line height.

## Alternatives considered

* **Keep the date above the source line.** Rejected: the clock then owns the
  reading line, which makes the first record of a day look like a different
  kind of row.
* **Continue history from `scrollTop` after each prepend.** Rejected:
  `preserveViewport` intentionally changes that value, so the offset records
  the editor's mapping rather than the reader's intent.
* **Replace the composer with a trailing CodeMirror input now.** Rejected until
  slash commands, templates, link completion, attachment insertion and voice
  capture have equivalent source-editor behavior.
* **Make the composer look like a floating card.** Rejected: a file append
  should not introduce a panel that disappears when the entry is written.

## Compliance

* `JournalPage.day-rhythm.test.tsx` verifies the date/clock gutter and that
  history continues after a preserved viewport moves the old top offset.
* `JournalComposer.test.tsx` verifies the content type and inline variant.
* `format-captured-at.test.ts` verifies same-year, cross-year and today labels
  for both the gutter and the fixed reading stamp.
* `JournalComposer.tsx` and `JournalPage.tsx` must call the shared date
  formatter; they must not build their own month/day strings.
