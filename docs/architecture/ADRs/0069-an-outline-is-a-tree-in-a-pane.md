# ADR-0069: An Outline Is a Tree in a Pane

* **Status**: Accepted, revised by `ADR-0339`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-outline/{model/outline.ts, model/reveal.ts,
  components/NoteOutline.tsx, components/OutlinePane.tsx}`, `pages/NotePage.tsx`);
  `F-OE-004`, `F-OE-009`; `ADR-0060` (the outline is beside the writing), `ADR-0054`
  (the fold marker), `ADR-0059` (the measure); `docs/design-system.md` §2/§7;
  R48 (Typora's outline marks the current header, and ships "Highlight Current Header"),
  R49 (VS Code's tree indentation and indent guides, with their defaults),
  R50/R51 (Obsidian's navigation-item and indentation-guide CSS variables),
  R52 (Google Docs' outline is a panel with a header), R53 (`aria-current="location"`)

> **Revised by ADR-0339:** the window rail keeps the 4px tree step, draws its
> guides at low contrast at rest, and centres the current row's brand segment
> on the guide rather than on a second parallel axis.

## Context

`ADR-0060` put the note's table of contents beside the writing, and left it drawn the
way the reading surface had drawn it since `F-OE-004`: rows indented by the number of
stars in the heading, inside a rounded card.

Three things were wrong with that, and the third is why this record exists.

**The indentation was the drawing.** `INDENT` mapped a level to `pl-0 … pl-20`, one
rem a step. At level 8 — which `packages/orgdown-fixtures/corpus` reaches on purpose,
and which any Org file may — the row's text began 80px into a 208px pane. The deeper a
document went, the less of it could be seen, and nothing in the drawing said where a
step came from: the rows were one colour at one size, so the staircase *was* the
structure.

**It had no name.** The pane was a rounded box of words standing in the page. Nothing
in it said what it was; a reader who had never opened an outliner had to infer the
list from the words in it. (The reading surface's copy could afford that — the
document around it is the answer — and the pane cannot.)

**The mark could be off screen.** `ADR-0060` made the outline follow the caret, and
Typora ships a command for exactly this reason (R48): *"if you cannot find the item
for the current header, you can click **Highlight Current Header**"*. In a note of
twenty-one headings the outline is taller than the window, and the pane had no scroll
of its own, so the row that was marking where the writer was could be below the pane's
own bottom edge — a mark you cannot see is not a mark. Measured in the running app
before this record: the pane started at `top-24`, 96px below the top of the content
column, while the document card it belongs to started at 192px.

## Decision

### 1. The outline is the document's tree

`outlineTree(entries)` turns the flat, document-ordered list into nodes with children,
and the component draws a section's subsections as a list **inside that section's own
row**. Nesting is the drawing, and it has three consequences worth stating:

* The indent step is small — 8px of margin, a 1px rule, 4px of padding — because the
  indentation is no longer the only thing carrying the structure. This follows the
  reference: VS Code's `workbench.tree.indent` defaults to **8px**, with a minimum of
  4 and a maximum of 40 (R49).
* The indent **guide** is the nested list's own hairline, so it spans exactly the
  sections it belongs to rather than being painted per row. Obsidian's own navigation
  tokens name both halves of this: a nav item has a padding and an indentation-guide
  width and colour (R50, R51).
* Nesting is by **containment**, not by counting stars. `*` followed by `***` nests
  one step, because the level-3 heading *is* inside the level-1 section. Indenting by
  the difference in stars would draw a level for a section nobody wrote.

The guides are drawn **only while the pointer is on the tree** — VS Code's default
(`workbench.tree.renderIndentGuides: onHover`, R49). They answer "which section is
this one inside", and that is a question asked with the pointer; drawn always, the
deliberately eight-level corpus fixture becomes a fan of lines beside the words the
pane exists to show. The border is transparent rather than absent at rest, so
revealing it moves nothing.

### 2. A pane says what it is

`OutlinePane` is the outline as a place: a surface of its own (`bg-subtle`,
`rounded-card`, `shadow-card`), a title (`大纲`) at its top left, and the tree inside a
scrollport of its own, capped at `calc(100vh - 11rem)`.

The reading surface keeps the same tree with **no title**, drawn on a card's inset fill
(`bg-ui`) where it already was. That is not an inconsistency: a pane floats and must
answer for itself, and a table of contents above a document is answered by the
document. Obsidian draws the first as a pane in the right sidebar and has no second
(R43); Google Docs draws the second as a panel whose header is the word "Outline"
(R52). We draw both, so one of them needs the title and the other does not.

The pane also begins where the document column begins (`sticky top-6`), rather than
hanging 96px above the card it describes.

### 3. The pane keeps the mark in sight

`revealOffset` is arithmetic over the pane's own scrollport: given the scrollport's
height and scroll position and a row's offset inside its content, it returns the
`scrollTop` that puts the row 12px inside the edge, or `null` when the row is already
visible. `OutlinePane` measures the current row against the scrollport and sets that
`scrollTop`; **the document is never scrolled**.

`scrollIntoView({ block: 'nearest' })` would have been one line and would have been
wrong: it walks up and scrolls every scrollable ancestor, and the note page is inside
the one scrollport the shell has (`docs/design-system.md` §2). Following the caret
would then drag the document out from under the writer.

### 4. The row says where, not what

The current row carries `aria-current="location"`. It said `true`, which is a legal
value and says less: ARIA defines `location` as *"the current location within an
environment or context"* (R53), which is what a row in a note's own tree is, and asks
for exactly one element in a set to carry it. `page` would be wrong at the same
altitude — the note is the page, not the section.

## Consequences

* A note eight levels deep is legible in a 208px pane: the deepest row starts 13px per
  level in, the structure is legible by indentation at rest and by hairlines on hover,
  and a title says what the pane is.
* The outline of a long note is fully reachable — it scrolls inside the pane — and the
  row marking the caret's section is brought into that view whenever the caret moves.
* `outlineTree`, `revealOffset` and the row drawing are three small pieces with one
  job each, and all three are tested without a browser: nesting, the skipped-level
  rule, the four branches of the reveal, and the row's own attributes.
* Folding is still not reflected here. `ADR-0060` left "the outline collapses when a
  subtree folds" undone because folding lives in the editor's state and the outline
  knows only the text. That is still true, and it is now a named gap rather than an
  implied one: the outline's own `…` chip in the editor says a section is folded, and
  the outline does not.
* The tree is a `nav` inside the page's `aside`, as before, so the landmark names a
  screen reader hears are unchanged (`complementary "大纲"` around
  `navigation "目录"`).

## Alternatives considered

* **Indent each row by its number of stars** (what it was). Honest to the file, and it
  spends the pane's width on whitespace: at eight levels nothing is left to read.
  Nesting keeps the same information and gives the width back.
* **Never draw the guides.** Cheapest, and it leaves "which section is this inside" to
  be counted in 13px steps.
* **Draw the guides always.** The corpus fixture — deliberately pathological, and the
  dataset a developer sees most often — turns into seven parallel lines with seven
  different starting points.
* **Position rows absolutely and paint guides from computed offsets.** The same
  drawing, without the browser's own nesting to keep the two in step.
* **`scrollIntoView({ block: 'nearest' })`.** See §3: it scrolls the page, not the
  pane.
* **A title on both copies.** A table of contents inside a note is already explained by
  the note; a heading above it would be furniture.
* **`aria-current="true"`, or `"page"`.** `true` is what it was and says only "current
  something"; `page` names the wrong thing.

## Compliance

* `apps/web/src/features/note-outline/model/outline.test.ts` — `outlineTree` nests
  subsections under the section they are written under, nests one step when levels
  skip, keeps consecutive level-1 headings at the top, and carries the entries (with
  their lines) into the tree.
* `apps/web/src/features/note-outline/model/reveal.test.ts` — the four branches:
  already visible, below the pane, above the pane, and the row flush against the top
  edge.
* `apps/web/src/features/note-outline/components/NoteOutline.test.tsx` — a row per
  section in document order; a subsection drawn in a list inside its parent's row;
  exactly one row carrying `aria-current="location"`; none when the caret is above the
  first heading; the whole heading in the row's `title`; a click following the anchor.
* `apps/web/src/features/note-outline/components/OutlinePane.test.tsx` — the pane names
  itself; the current row's `scrollTop` correction is computed from stated boxes
  (jsdom has no layout) and is not applied when the row is already visible.
* `apps/web/src/pages/NotePage.test.tsx` — the outline beside the editor marks the
  caret's section (now as `location`) and a click still moves the caret without
  touching the text.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`), against the
  `corpus` dataset: the eight-level fixture draws as a tree with its title and the
  current section filled; the twenty-one-heading fixture's pane is 444px of scrollport
  over 630px of list, and pressing its last row moved the pane's `scrollTop` to 186
  with the marked row landing inside the window (the correction is clamped by the end
  of the list); the `demo` dataset's five-heading note draws flat, with no guides and
  no staircase.
* `pnpm verify` — the whole gate.
