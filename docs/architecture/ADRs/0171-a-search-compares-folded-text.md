# ADR-0171: A Search Compares Folded Text

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B5`; `F-IA-003`, `F-OE-005`)
* **Scope**: `packages/orgdown-index` (`fold.ts`, `search.ts`, `query.ts`),
  `apps/web` (`entities/journal-entry/api/journal-repository.ts`,
  `features/notes-grid/model/filter-notes.ts`); `F-IA-003`, `F-OE-005`,
  `F-OE-014`; `ADR-0002` (a derived thing must be explainable from the text)

## Context

Search was a substring scan comparing characters exactly, lower-cased first. For
a workspace of Chinese notes that fails for reasons **the reader cannot see**:

* an IME inserts a space — `间隔 重复` is what somebody types, `间隔重复` is what
  the note holds;
* full-width and half-width are different characters in Unicode — `复盘：` and
  `复盘:` look identical and are not;
* a phrase may be wrapped across a line break, which a per-line scan never sees.

Each of those is a query that returns nothing for a workspace that clearly
contains the thing, which is the worst failure a second brain can have: the user
concludes it was never written down.

The same defect existed in **three** places, because the matching was written
where it was needed: the workspace search (`searchDocuments`), the journal's own
entry scan (`searchEntries`, which did its own literal `includes`), and the notes
list's narrowing (`filterNotes`). Measured first, with a query typed the way an
IME types it: the workspace search found nothing, the entry scan found nothing,
and the notes list narrowed to nothing.

## Decision

### 1. Matching happens on a folded form, and never shows it

`foldForMatch` (in `orgdown-index`) normalises with **NFKC**, lower-cases, and
removes whitespace. NFKC is what maps full-width forms onto their ordinary ones —
`ＧＰＴ` → `gpt`, `１２３` → `123`, `：` → `:` — and it is the reason this is one
line rather than a table of character classes to keep.

`findFolded` answers **where** a folded needle is, in the coordinates of the
original text: it builds the folded haystack together with a map from each folded
character back to the character it came from (NFKC may turn one character into
several), so the snippet a reader sees and any highlight cut from the hit are the
text they wrote. The folded form is a comparison, and nothing else.

### 2. Every place that matches what somebody typed uses it

* `searchDocuments` — the workspace search, and through it the query engine's
  free-text terms (so a filtered query like `tag:阅读 间隔 重复` matches the same
  way a plain one does);
* `searchEntries` — the journal's entry scan, which no longer has a matcher of
  its own;
* `filterNotes` — the notes list's narrowing.

### 3. What it deliberately is not

**Not a typo matcher.** Edit distance would make `间隔重复` match `间隔重量`, and a
result nobody can explain from the text is worse than no result
(`ADR-0002`). **Not applied to filter values**: `path:`, `title:`, `tag:` and
`link:` name something the user picked from a list, and a name that matches several
things is a different grammar. **Not applied to the quick switcher's field names**
(`tag:`, `todo:` are identifiers) and not to the small in-app pickers
(`MergeTagDialog`, `AppendToNoteDialog`), which show the list they are matching
against — both are named here rather than quietly left.

## Consequences

* **Measured in the running application** (real browser, `demo` workspace):
  `间隔 重复` returns **exactly the same two results** as `间隔重复`;
  `复盘：上周` and `复盘: 上周` both find the entry that spells it with a full-width
  colon; and the notes list's filter narrows to `4 / 5 篇` for the space-typed
  query (`/tmp/folded-search.png`). Before the change all three returned nothing.
* **One rule, three callers**: the fold lives in `orgdown-index` and the app
  imports it, so the next surface that matches typed text has one place to look
  rather than a pattern to copy.
* **It is still a substring scan.** Semantic ranking is the PRD's goal and this is
  the floor it has to beat (`B5`'s remaining items: 语义检索, 追问时重新检索);
  this record makes the floor honest rather than replacing it.
* **The snippet is the reader's text**: the folded form never reaches a result
  list, a highlight or an export.

## Alternatives considered

* **Lower-case and strip spaces only.** Rejected: full-width forms are as common
  as spaces in this product's notes, and NFKC is already the standard answer.
* **A per-line fold** (keeping the existing "scan the lines" shape). Rejected: a
  phrase wrapped across a line break is the phrase, and a scan that cannot see it
  reports a document as not containing what it contains.
* **Fuzzy matching by edit distance.** Rejected for now: it makes a query mean
  something the reader cannot verify, and the PRD's next step on this line is
  semantic retrieval, which is a different (and honest) way to be forgiving.
* **Apply it to the filter values too.** Rejected: `tag:读书技术` matching
  `读书/技术` would make a namespace filter mean something else, and the filter is
  fed by a suggestion list (`F-OE-014`).
* **Keep three matchers and fix each in place.** Rejected: that is how the defect
  happened — three copies of "what does this query match", and a fourth surface
  would have made a fourth.

## Compliance

* `packages/orgdown-index/src/fold.test.ts` — what the fold does to case,
  whitespace, full-width forms and digits; where a hit is in the original text,
  including a character NFKC turns into two, and a phrase written across a line
  break.
* `packages/orgdown-index/src/search.test.ts` — a query typed with a space, with
  full-width punctuation and with full-width Latin all find the document; the
  snippet is the line as written; a phrase split by a line break is found.
* `packages/orgdown-index/src/query.test.ts` — the free-text half of a filtered
  query matches the same way a plain search does.
* `apps/web/src/features/notes-grid/model/filter-notes.test.ts` — the list
  narrowing matches the way the words might have been typed.
* Measured on the running application: the observations in Consequences, screen
  and results included.
* `pnpm verify` — the whole gate.
