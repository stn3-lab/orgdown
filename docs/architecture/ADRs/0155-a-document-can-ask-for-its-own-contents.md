# ADR-0155: A Document Can Ask for Its Own Contents

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C7`; `F-OI-001`)
* **Scope**: `packages/orgdown-export` (`toc.ts`, `escape.ts`, `html.ts`,
  `markdown.ts`, `docx.ts`, `epub.ts`); `F-OI-001`, `F-DP-006`; `ADR-0118`
  (a document that leaves carries its own addresses), `ADR-0101` (the book's own
  navigation), `ADR-0018` (`#+NAME:` owns a name), `ADR-0069` (how an outline
  nests), `ADR-0085` (deterministic exports), `ADR-0063` (one grouping rule)

## Context

Org has a keyword for a table of contents: a document that writes `#+TOC: 2` is
asking for a list of its own headings, two levels deep, where the line stands.
This application's exporters treated **every** file keyword as metadata about the
document — which is right for `#+TITLE:`, `#+AUTHOR:`, `#+ATTR_HTML:` — and that
rule swallowed `#+TOC:` with them. The request disappeared without a word: the
exported document simply had no contents list, and nothing in the file or the
interface said why.

Two things were already in place and made this a small change rather than a new
feature. `ADR-0118` had given every heading an anchor, and had already built a
book's per-chapter navigation out of exactly the list `#+TOC:` asks for
(`chapterToc`, in the EPUB writer). And `ADR-0085`'s Word writer already rendered
`[[http…][label]]` as a real hyperlink — so the machinery for a link existed; what
was missing was a *destination inside the document*, which is what a bookmark is.

## Decision

### 1. `#+TOC:` is answered where it stands

`tocRequestOf(line)` reads Org's own two spellings — `#+TOC: 2` and
`#+TOC: headlines 2` — plus the bare keyword, which means headlines at the depth
Org defaults to (2). The depth is clamped to what a heading can be (1–6).
**`tables` and `listings` are not honoured**: they ask for a list of the
document's tables or code blocks, this renderer does not build one, and answering
"tables" with a list of headings would put the wrong list in the file. A request
we do not understand is dropped, exactly as it was before.

The list stands where the keyword stands, which is what Org does and what the
writer meant: a contents list belongs at the top because the line is at the top,
not because the renderer decided so.

### 2. The rows point at the addresses the document really has

`sectionAnchors` — the rule `ADR-0118` wrote, and the one the application's own
`?section=` links follow — decides **which** sections have an address: a heading
whose derived anchor the document spent on a `#+NAME:` block (`ADR-0018`) has no
id, so it gets no row. A row that links to an id the document does not carry is
worse than a missing row, and this is the same rule the book's navigation already
used — one implementation now, in `toc.ts`, rather than two that could disagree.

### 3. The nesting rule is the outline's

`tocTree` nests a flat list of headings the way the outline pane does: a section
is written inside the nearest one above it that is shallower, and a **skipped
level counts as one step** (`ADR-0069`). `**` under `*` is one step in; `***`
directly under `*` is also one step in, because the heading the writer skipped
does not exist and an empty row for it would be a list of something that is not
there.

### 4. Each format draws it the way that format can

* **HTML** (and therefore the standalone HTML export, the share pages, and every
  EPUB this application writes): `<nav class="toc"><h2>目录</h2>` and a nested
  `<ol>` of links to the section ids.
* **Markdown**: a nested list of links, and — because Markdown leaves anchor
  generation to whichever renderer reads the file, and two renderers decide
  differently — the export **writes the anchor down** (`<a id="…"></a>`) above
  each heading the list names. Only in a document that asked for a list: no other
  Markdown export changes by a byte.
* **Word**: a `目录` heading and one paragraph per section, each an **internal
  hyperlink** (`w:hyperlink w:anchor`), indented one step per level.
* **EPUB**: the document's own list arrives through the HTML renderer, and the
  book's navigation is unchanged — a reader navigating the book and a document
  listing its own sections are two different questions, and both are answered.

### 5. Every heading is a place something can point at

`ADR-0118` noted the gap in the Word writer: headings carry Word's own styles, so
the navigation pane works, "but no fragment targets". Every heading now gets a
**bookmark**, whether or not the document asked for a contents list — a place
nothing can point at is a heading Word shows and Word's cross-references cannot
reach.

Word's rule for a bookmark name is narrower than ours: it must start with a letter
or an underscore and may hold letters, digits and underscores only, so the
application's own anchor (`周报-2026-09`, dashes and spaces and all) is mangled
into `_周报_2026_09`, with a numeric suffix when two headings reduce to the same
name. The mangling is deterministic and the ids are derived from the line, so the
same document still produces the same bytes (`ADR-0085`).

## Consequences

* **Measured on the running application** (`demo` dataset, real browser): a note
  whose body begins with `#+TOC: 2` was exported twice.
  * The HTML contains `<nav class="toc"><h2>目录</h2><ol>` with one row per
    section — `#为什么有效`, `#schedule` (the heading's own `:CUSTOM_ID:`),
    `#把这套安排整理成模板`, `#下次是哪天让-org-算`, `#相关` — and every one of those
    ids is on a heading in the same file.
  * The Word file carries `w:bookmarkStart` for each of them
    (`_为什么有效`, `_schedule`, …) and one `w:hyperlink w:anchor` per row.
    **LibreOffice opens it**: the converted HTML shows `间隔重复 目录 为什么有效
    怎么安排 把这套安排整理成模板 下次是哪天，让 Org 算 相关 …` and resolves the rows
    as links to `#_为什么有效` and so on — which is the check `ADR-0085` used for
    the Word writer in the first place.
* **The one keyword that asked for content now gets it**, in every format this
  application writes documents in — including the share pages, which render
  through the same `orgToHtml`.
* **Named, not hidden**:
  * `#+TOC: tables` and `#+TOC: listings` are **dropped, not approximated** (§1).
  * The list is **not** added anywhere by itself: a document that does not write
    the keyword gets exactly the document it wrote. (A *book* still has its own
    navigation, because a book needs one to be navigable — that is `ADR-0101`'s
    decision, not this one.)
  * **The depth counts the document's own levels**, not the levels the export
    prints: a note exported as a section of a collection has its headings shifted
    down, and `#+TOC: 2` still means "the document's own first two levels".
  * The **application's own reading surface keeps treating `#+TOC:` as file
    metadata**, and that is a decision rather than an omission: the reading
    surface *has* a table of contents — the outline beside the text — and a
    document that carried a second one would be two answers to the same question.
    In an export there is no outline, which is exactly why the keyword exists.
  * **No page numbers** in the Word list: a field that Word has to update before
    it shows anything would be a list that is empty until somebody presses F9.

## Alternatives considered

* **Emit a Word `TOC` field** (`{ TOC \o "1-3" }`) so Word builds the list
  itself. Rejected: it shows nothing until the reader updates fields, it needs the
  reader to have the styles this writer defines, and "the document I exported has
  a table of contents" would then be a promise about the reader's behaviour
  rather than about the file.
* **Write the Markdown rows without anchors**, relying on each renderer's own
  heading ids. Rejected: two renderers generate those differently, so the same
  file would have working rows in one reader and dead ones in another; writing the
  anchor is the same trick the export already uses for `#+NAME:`.
* **Put the list at the top of every export**, keyword or not. Rejected: an export
  is the document the user wrote, and a document that did not ask for a contents
  list must not grow one.
* **Treat `#+TOC: tables` as "headlines"**. Rejected: it is a request for a
  different list, and silently answering a different question is how an export
  stops being the user's document.
* **Number the Word bookmarks** (`_Toc1`, `_Toc2`, …). Rejected: a bookmark is the
  name a person may use again in Word, and a counter says nothing about where it
  goes.

## Compliance

* `packages/orgdown-export/src/html.test.ts` — the list stands where the keyword
  stands and links to the ids the headings carry; the depth is honoured; both
  spellings and the bare keyword are read; nesting follows the outline rule; a
  section a `#+NAME:` claimed is left out; a document with no sections says
  nothing; `tables` is not approximated; inside a source block the keyword is code.
* `packages/orgdown-export/src/markdown.test.ts` — the nested list, the anchors
  written for exactly the headings the list names, and that a document without the
  keyword is unchanged.
* `packages/orgdown-export/src/docx.test.ts` — a bookmark for every heading with a
  name Word accepts (including the mangling and the collision suffix), rows as
  internal hyperlinks, indentation by level, and no list when none was asked for.
* `packages/orgdown-export/src/epub.test.ts` — the book's own navigation, which now
  shares `tocTree`/`tocListHtml` with the in-document list.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/export-toc-note.png`), with the Word file opened by
  LibreOffice (`/tmp/export-toc-lo/export-toc.html`).
* `pnpm verify` — the whole gate.
