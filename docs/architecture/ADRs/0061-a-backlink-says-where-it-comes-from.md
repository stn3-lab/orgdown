# ADR-0061: A Backlink Says Where It Comes From

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core/src/org/links.ts` (`referenceOccurrences`, `lineOfOffset`,
  `lineTextOf`), `apps/web/src/entities/journal-entry/api/journal-repository.ts`
  (`BacklinkSource`, `backlinksFor`, `referencesFrom`), `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/shared/components/OrgText.tsx` (`scale`); `F-OE-009`; `ADR-0057`/`ADR-0058`
  (what a document draws), `ADR-0060` (lines and carets); R43 (Obsidian's Backlinks plugin:
  "**Show more context** toggles whether to truncate or display the full paragraph that contains
  the mention")

## Context

`F-OE-009` made references work both ways, and the note page lists them: 本文引用 (what this note
points at) and 被引用 (what points at it). Both rows said *which document* — a label and, for an
entry, its day — and nothing about *what it says*.

That is half an answer. "被引用 3 处 · 复盘（第二周）" tells a reader that something points here;
it does not tell them whether following it is worth the trip, which is the only question a
backlink list exists to answer. Obsidian's Backlinks plugin answers it by having a setting for
exactly this — "Show more context" (R43) — and the same page already had the idea: **unlinked
mentions** have shown the sentence since they landed, because a sentence is what you judge.

## Decision

### 1. A source carries the place it links from

`BacklinkSource` gains `line` (zero-based) and `context` (the line's text). They are the **first**
place the document points here: a document that links four times is still one backlink, and the
reader is deciding whether to follow it, not reading four sentences. `backlinksFor` and
`referencesFrom` both fill them, from one helper, so a list of references can say where either way
round.

### 2. The line is a line of the document *as the application reads it*

For a note that is its **body** — `#+TITLE:` is metadata and does not appear in what the reader
sees — and for a journal entry it is its content. This is the same convention the editor and the
outline already use (`ADR-0060`), and it was worth getting wrong once in a test to notice: the
first expectation counted the title line, which is a line of the file and not a line of the note.

### 3. One rule for finding a reference, with a position

`extractReferences` returned unique reference *strings*; there was no way to ask **where** one is.
Core gained `referenceOccurrences` (the same pattern, with offsets), `lineOfOffset` and
`lineTextOf` beside it — one rule for what a reference is, two readers of it: the link graph and
the backlink row.

Nothing is invented when the text has moved on: a source whose reference is no longer in it
answers `line: null, context: ''`, and the row keeps its label. The index is rebuilt on write, but
between a read and this call a document can be edited, and pointing at a line that does not say
this would be worse than saying nothing.

### 4. The sentence is drawn by the reading surface

The row passes the context through `OrgText` — with no handlers, so an inner link is drawn as its
label — rather than printing the line as written.

That last part is a correction, and the screenshots are why: the first implementation printed the
line, and the demo's backlinks read `下周把"试一周"的结论写回 [[orgdown://note/间隔重复][间隔重复]]`.
Five ADRs have been spent taking that syntax off the reading surface; a list of references is not
the place to put it back. `OrgText` gained a `scale` prop (`'content' | 'small'`) for the same
reason: a *line* of a document shown inside a list row is the size of the row, not of the page it
came from.

## Consequences

* A backlink row answers "is this worth opening" without opening it: the sender's day and title,
  then the sentence.
* Rows are taller, and a sentence can be long: the context is clamped to two lines (`max-h-8`,
  `overflow-hidden`). A reader who wants the whole thing opens it — which is what the row is for.
* `OrgText` is now used in three sizes of context — a document, a hover preview, a list row — and
  the `scale` prop is what keeps the third from being as large as the first.
* `Context` for a document that links here twice shows the first sentence only. Obsidian shows
  each mention; ours is a list of *documents* by design ("被引用 N 处" counts documents), and
  changing that is a different decision about the list, not about the row.

## Alternatives considered

* **Print the line as written.** It is what the unlinked-mentions list does, and it is right there:
  a mention is by definition *not* a link, so it contains no syntax. A backlink always does.
* **Strip the link syntax with a pattern of our own.** Cheaper than rendering, and it would be a
  second rule for what `[[target][label]]` means — the one thing this codebase has refused to do
  since the exporter and the editor stopped disagreeing.
* **Show every mention, not every document.** Closer to Obsidian's pane, and it changes what the
  list is: three references from one long note would push every other source off the screen.
* **A "Show more context" toggle**, as Obsidian has. A setting for one line of text is a setting
  nobody will find; the row shows a clamped sentence and the note is one click away.

## Compliance

* `packages/orgdown-core/src/org/links.test.ts` — references are found with their offsets, a
  trailing full stop is not part of one, duplicates are kept (two mentions are two places), and
  offset-to-line and line-to-text agree with the editor's convention.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — a note quoting an entry
  reports the line the reader sees and that sentence; a document pointing here twice reports the
  first place; the outgoing list carries the same two facts; a dangling reference still gets a
  row with its line.
* `apps/web/src/pages/NotePage.test.tsx` — the 被引用 section shows the sentence as well as the
  source.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): the demo's three
  backlinks read 「• [ ] 下周把"试一周"的结论写回 间隔重复」, 「关于 间隔重复 的一章，比想象中实用：…」
  and 「上周的线索多数来自 间隔重复：…」 — the sentence, not the markup.
* `pnpm verify` — the whole gate.
