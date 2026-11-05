# ADR-0078: The Outline Folds to a Rail

* **Status**: Accepted, revised by `ADR-0306`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-outline/components/{OutlinePane,OutlineRail}.tsx`,
  `features/note-outline/model/outline.ts`, `pages/NotePage.tsx`,
  `shared/lib/settings/workspace-settings.ts`); `F-OE-004`; `ADR-0069` (an outline is a
  tree in a pane), `ADR-0060` (the outline is beside the writing), `ADR-0054` (the fold
  marker is a chevron, not a strip); `docs/design-system.md` §2/§5/§7;
  R59 (Obsidian's Outline plugin lists the active note's headings and is clicked to
  navigate), R60 (VS Code's Outline is a *section* with a header of its own controls),
  R61 (VS Code hides the side bar by a command and a button, and the Activity Bar stays),
  R62 (Apple's sidebars: let people hide it, give them a button, and never hide it by
  default)

* **Amended by** `ADR-0092`: what stays when the pane folds was redrawn as a **ruler of the
  document** — the rail is the pane's own column drawn narrow, a mark is placed by the line its
  section is written on, and pointing at one magnifies it and says how many lines it runs for.
  The decision here (a folded outline leaves something to click, it is the same landmark, and it
  is folded by a workspace setting that is off by default) stands.

## Context

`ADR-0069` made the outline the document's tree in a pane beside the writing, and left two
things that only show up once somebody actually writes a long note in a wide window.

**The pane had no anatomy.** Measured in the running application (`docs/guides/ui-probes.md`,
the `demo` dataset, 1440×900): the pane is 208×162 at the top of the right column, while the
document's own card begins 192px below it. What is in that box is a line of 13px text
(「大纲」) and four rows. A sidebar section in the applications this interface is measured
against is not a name and a list: it is a **header** — the name, and the controls that belong
to that view — over a body that scrolls under it. Obsidian's outline is a core-plugin view of
the active note (R59); VS Code's is "a separate section at the bottom of the Explorer view",
whose own header carries its sort mode, its cursor tracking and its filter box (R60).

**There was no way to get the width back.** The only thing that took the pane off the screen
was a window narrower than `xl` — the pane's existence was decided by the window's size rather
than by what the writer wants, which is the one case Apple names for hiding a sidebar:
*"People sometimes want to hide the sidebar to create more room for content details or to
reduce distraction"* (R62). Hiding and showing is a **button**, and it is not the default,
because *"a hidden outline that nobody hid"* is navigation nobody can find (R62).

## Decision

### 1. The pane is a header over its own scrollport

The pane keeps everything `ADR-0069` decided about the *tree* and gains the anatomy of a
section:

* a header row — a `ListTree` glyph in the disabled ink, the name 「大纲」, the number of
  sections in tabular figures, and the control that folds the pane away;
* a `border-subtle` hairline under it, which is this interface's separator (`docs/design-system.md`
  §5) and, here, the line that says where the fixed part stops and the scrolling part starts;
* the tree in a scrollport that fills the rest of the column, so the name and the way out stay
  on screen in a note with fifty headings (the reveal arithmetic of `ADR-0069` §3 is
  unchanged; it moves this scrollport and nothing else).

The pane is a **column of the window**: `sticky top-6` with `h-[calc(100vh-3rem)]`, so it begins
with the document column and ends where the window does. It is still a `bg-subtle` card with
`rounded-card` and `shadow-card` — the interface has one surface vocabulary and this is its
only way to be a surface.

The count is not decoration. It is the one number that says what folding the pane costs, and
a list that cannot show everything at once is expected to say how much there is.

### 2. The pane folds to a rail, and the rail is the outline too

Folding replaces the pane with a **rail** in the same place: a 44px `bg-subtle` column, a
button at its top that brings the pane back (`PanelRightOpen`, labelled 展开大纲), and one mark
per section in document order.

The rail is not a placeholder. It is the outline drawn with the width taken away:

* a mark's **length** carries its depth — 22px at the top level, 5px shorter for each section
  that contains it, with a floor of 8px so a section eight levels down is short rather than
  gone. A rail has no room for indentation, and Apple's own rule is that a sidebar shows "no
  more than two levels of hierarchy" (R62); the depth still has to go somewhere, so it goes
  into the one dimension the rail has.
* the mark for the section the caret is in is drawn in `brand-primary`; every other mark is a
  fill that darkens under the pointer.
* pointing at a mark names its section (`title`), and clicking it goes there — the same act the
  pane's rows perform, through the same handler, which is why the rail takes `onOpen` rather
  than an id to scroll to.
* the marks live in the same landmark the tree lives in (`navigation "目录"`), so folding the
  pane does not move a screen reader to a different place, and exactly one mark still carries
  `aria-current="location"`.

This is the shape VS Code keeps when its side bar is hidden — the Activity Bar stays, and the
title bar's toggle brings the bar back (R61) — narrowed to what a document's outline needs.

### 3. Folding is a workspace setting, and the default is "shown"

`outlineFolded` is a boolean in the workspace settings file, beside `notesLayout` and
`tasksLayout`, and off by default. Two reasons, and both are stated above:

* the choice is a **reading habit**, not a fact about one note: a writer who folded the outline
  to get the width back did not mean "for this note, this once". Settings travel with the
  workspace so the same folder opens the same way on another machine, which is the argument
  `F-OE-005` already made for the note list's layout.
* *"Avoid hiding the sidebar by default to ensure that it remains discoverable"* (R62). The
  setting exists; nothing turns it on but the user.

The pane only exists while writing a note with at least `OUTLINE_MINIMUM` headings
(`ADR-0060`), so the setting is a preference about that pane and never hides anything else.

## Consequences

* A writer with a wide measure can have the text and the outline, or the text alone with a rail
  that still says where they are; before this record, the second choice was "make the window
  smaller".
* The outline's three states (quiet, hovered, current) and the tree's indentation guides are
  unchanged, so `ADR-0069`'s rules still have one place to live.
* The rail is a second place where an outline row can be clicked, and it is a much smaller
  target: 44px wide, one row per section. It is deliberately *not* the primary way to move
  around a note — the pane is (that is why it is the default) — and its marks are `title`-labelled
  so pointing at one is not a guess.
* Folding a subtree in the editor still does not fold the outline (`ADR-0060`, `ADR-0069` §4).
  That gap is untouched by this record.
* The reading surface's copy of the tree (a card above the body, no title) is untouched: a
  table of contents inside a document is answered by the document, and there is no pane there
  to fold.

## Alternatives considered

* **Leave the pane as it is and let the window's width decide.** What it was. The pane is
  either too narrow to matter or always present at 208px, and the only lever the writer has is
  the window.
* **A chevron floating at the pane's edge, outside the pane.** Half the width of this solution
  in code and much worse in the hand: an unlabelled glyph at the window's edge is a target of
  about 16px² that says nothing about what it folds.
* **Hide the pane completely when folded.** Cheapest, and it makes "where am I in this note"
  unanswerable while writing, which is the thing the pane exists for. VS Code's hidden side bar
  leaves the Activity Bar (R61); the rail is that idea.
* **A rail of dots, one per section, all the same length.** It draws how *many* sections there
  are and not how the document is shaped, which is the one thing the pane was rewritten to say
  (`ADR-0069` §1).
* **Vertical 「大纲」 text in the rail.** It spends the rail's only axis on a word the button
  above it already says, and rotated Chinese in a 44px column is hard to read at any size.
* **A separate setting in the settings dialog.** A dialog row for a control that already exists
  where the pane is: the button is the setting's UI, and the file is where it is remembered.
* **VS Code's sort and filter controls in the header.** They belong to a symbol tree with
  hundreds of entries; a note's headings are what the author typed.
* **Drag a row to rearrange the sections** (Obsidian's outline does this, R59). Dragging a
  heading moves text in the file, which is a different decision with a different undo story;
  today a row moves the caret and the document is not touched (`ADR-0060` §3).

## Compliance

* `apps/web/src/features/note-outline/model/outline.test.ts` — `outlineRows` lists every section
  with its depth, parents before children; a skipped level costs one step of depth; an empty
  outline is no rows.
* `apps/web/src/features/note-outline/components/OutlinePane.test.tsx` — the pane names itself
  and says how many sections there are; the fold control asks for the rail; folded, the pane is
  gone, every section has a mark, the mark for the current section carries
  `aria-current="location"`, the landmark is the same one, a mark goes to its section, and the
  rail's button asks for the pane back; the reveal arithmetic of `ADR-0069` is unchanged.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — `outlineFolded` is read when
  it is a boolean, defaults to `false`, and falls back to `false` for a value that is not one;
  the round trip through the carrier carries it.
* `apps/web/src/pages/NotePage.test.tsx` — the outline beside the editor still marks the caret's
  section and a click still moves the caret without touching the text.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset at 1512×900): the pane measures 208×852 with its bottom 11px above the window's, its
  header holds the name, the count (4) and the fold button; pressing 折叠大纲 leaves a 44×122
  rail whose four marks are 22px long with the current section's in `rgb(94, 92, 230)`; the
  rail's button restores the 208px pane. Settings written by the probe live in the probe's own
  profile, so a screenshot session does not change the user's workspace.
* `pnpm verify` — the whole gate.
