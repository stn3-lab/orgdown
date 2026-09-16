# ADR-0203: A Reference Is a Link in Word Too

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0200` recorded in its own
  "Named, not hidden": "`((名字))` in the text is still plain text")
* **Scope**: `packages/orgdown-export/src/docx.ts` (`runsOf`,
  `placeByName`), `packages/orgdown-export/src/docx.test.ts`,
  `scripts/word-bookmark-probe.mjs`; `ADR-0018` (a named block is addressable),
  `ADR-0200` (its bookmark in Word)

## Context

`ADR-0200` gave every `#+NAME:` block a Word bookmark, so the two lists of
tables and listings could be rows a reader follows. It left one thing behind and
said so: a **reference in the text** — `[[名字]]` or `((名字))` — was still
copied as words, because the export renderer refused every link target that is
not a URL.

That is now the only place the four backends disagree about what a name means.
HTML links the reference to the block it names, Markdown writes an anchor next to
the block and links to it, and the EPUB inherits HTML. Word has the bookmark and
the link machinery; it was simply never told.

## Decision

### 1. A name this document declared is a place, not a link target

`runsOf` resolves an inline reference the way the other renderers do: against the
names **this document declared** (`ADR-0018`), matched ignoring case and
surrounding whitespace — the courtesy `findNamedBlock` and the reading surfaces
already extend.

| Written | What Word gets |
| :--- | :--- |
| `[[那句话][见那句]]` | `<w:hyperlink w:anchor="_那句话">见那句</w:hyperlink>` |
| `[[那句话]]` | the same link, labelled `那句话` |
| `((那句话))` | the same link, labelled `那句话`, without the parentheses |
| `[[没有这个名字]]` | the words the author typed — Org shows a link's label, and this renderer has always agreed |
| `((不是名字))` | the aside it is, parentheses and all |

The order of the checks is the one the HTML renderer uses: a declared name first,
then an attachment, then a URL. A name is not a file and not a scheme, and
checking it last would send `[[那句话]]` down the path meant for relative paths.

### 2. The bookmark is looked up by name, in one map

The bookmarks are built once (`ADR-0200`), in document order, from headings and
named blocks together. `placeByName` is the second key for the same values — the
name as written, lower-cased — so a reference and a list row cannot end up
pointing at two different bookmarks for one element.

## Consequences

* A note that keeps its ideas in named blocks can hand somebody a Word file in
  which those references are clickable, which is what the other three exports
  already delivered.
* Nothing else about a Word export changes: a document with no names, and a
  document whose references name nothing, are byte-for-byte what they were.
* The four backends now agree about every case in the table above, which is the
  state `ADR-0200` was aiming at.

### Named, not hidden

* **Word cannot follow a reference to a block in *another* file.** `file:`
  targets stay the label — an attachment is not a bookmark, and a book that
  pointed at a file the reader does not have would be a link that goes nowhere.
  Cross-document references are a workspace-level feature (a note's `#+INCLUDE:`
  and the application's own links), not a Word one.
* **A name is matched case-insensitively and folded, not normalised.** Two names
  that differ only in case are one name here, as they are everywhere else in this
  application; nothing tries to guess at a typo.
* **A heading's own anchor is still addressable too.** A reference may name a
  heading's derived anchor rather than a `#+NAME:` block, because both live in the
  same namespace (`ADR-0018`) and the map is built from both.

## Alternatives considered

* **Link every unknown target as a name.** Rejected: `[[notes/other.org]]` is a
  path, and turning a path into a bookmark nobody declared is a link that goes
  nowhere.
* **Keep copying the words and say why in the document.** Rejected: a Word file
  with a paragraph explaining that the reference would have been clickable is
  worse than the click.
* **Make `((名字))` plain text and link only `[[名字]]`.** Rejected: they are the
  same construct in Org with the same meaning, and the short spelling is the one
  people type inside a sentence — exactly where a link is worth having.
* **Resolve names through the workspace** (a reference to another note's block).
  Rejected for now: a Word file travels alone, and a link into a document the
  reader does not have is the failure this application refuses everywhere else.

## Compliance

* `packages/orgdown-export/src/docx.test.ts` — `[[名字][说明]]` becomes a link to
  the block's bookmark, `((名字))` becomes the same link with the parentheses
  gone, and a name the document does not declare stays the words it was written
  with, with no anchor at all (**removing either branch fails exactly one of
  them**).
* `node scripts/ui-probe.mjs scripts/word-bookmark-probe.mjs --seed demo` — the
  real browser export now contains a note that references a named paragraph, and
  **LibreOffice** converts the file and writes `href="#_那句话"` beside the two
  list anchors: a word processor's own answer, not this repository's.
* `pnpm verify` — the whole gate, which packages and checks the application.
