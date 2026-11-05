# ADR-0306: An Outline Does Not Set the Page

* **Status**: Accepted, revised by `ADR-0315`
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0060`, `ADR-0078`, `ADR-0092`, `ADR-0108`, `ADR-0304`
* **Scope**: `apps/web/src/features/note-outline/`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `scripts/document-margins-probe.mjs`, `scripts/page-alignment-probe.mjs`,
  `docs/design-system.md`, `docs/research/outline-patterns.md`

## Context

`ADR-0304` correctly separated the two reading aids: the outline belongs on the
left and paragraph material belongs on the right. Its implementation made the
outline a persistent third column, however. The title stayed on the document's
reading rail while a leading gap pushed the body to another origin. The result
was a page that claimed to have one reading axis while drawing two.

The persistent column also made a navigation tool compete with the content it
was meant to navigate. It consumed width at every moment, required a durable
open/closed setting, and made a short or occasional glance at the directory
feel like changing the document's layout.

Reviews of Typora, Obsidian, VS Code and community outline plugins show a
different family of solutions: an optional panel, a gutter rail, a minimap or a
temporary floating directory. None is documented as placing a permanent column
between the title and the body. The source record is
`docs/research/outline-patterns.md`.

## Decision

### 1. Title and writing share one origin

The document title, the first rendered editor line and the reading column begin
on the same x-axis. A navigation affordance must not add a leading gap, margin
or flex item to the body.

This is a structural constraint, not a spacing preference. The acceptance
tolerance is 2px, measured from rendered glyph or line edges.

### 2. At rest, navigation is a transparent gutter rail

On desktop, a note that earns navigation shows a **28px transparent rail** in
the page gutter to the left of the reading axis. The rail has:

* no panel fill, border, shadow or rounded card;
* no visible "Outline" heading or section count;
* one small expand control;
* a map of written lines and section marks;
* one current-section indicator.

The rail may show the section title and line count in a tooltip because the map
cannot speak those facts. The rail itself remains visually quiet.

### 3. The expanded directory is a temporary layer over the paper

Opening the directory draws a left navigation layer while leaving the title,
first writing line and reading measure unchanged. On desktop it is:

* 288px wide;
* aligned to the document's left page edge and beginning below the heading;
* filled with the stage tint, not mistaken for another sheet of paper;
* separated by one right edge rule, a restrained shadow and a short fade;
* unrounded, with no four-sided border and no header row.

The layer is not a modal: focus is not trapped, the document remains the
context, and the tree keeps its ordinary navigation semantics.

It closes when a section is chosen, when Escape is pressed, or when the pointer
returns to the page. It never persists merely because the note is long.

### 4. Phone and compact layouts use a sheet

Below `1120px`, the desktop rail is absent. The document controls open the same
tree in a modal sheet with a visible title and close control. The mobile sheet
and the desktop layer share `NoteOutline`, current-section state and the jump
path.

The right margin remains material only at every width.

### 5. Scale decides whether the entrance exists

The outline entrance appears when either condition is true:

* the note has at least **3** non-empty headings;
* the note has at least **1,200** non-whitespace characters.

The threshold decides whether navigation is useful. It no longer decides a
column width or a document layout mode.

### 6. There is no durable outline-folded setting

`outlineFolded` is removed. Openness is transient interaction state owned by the
outline component, not a workspace preference. Existing workspace files that
still contain the key continue to open; the parser ignores the retired field.

## Consequences

* Every note keeps one visible reading axis at every width.
* The outline can no longer make a short line look indented or a long note look
  like it has a different template.
* A long note gains a small, discoverable navigation mark without permanently
  paying for a directory column.
* Opening navigation temporarily covers part of the body. The tint, edge and
  fade make that occlusion explicit; it is a deliberate temporary layer rather
  than an unexplained gap.
* Material remains on the right and cannot be displaced by the outline.
* One obsolete workspace preference disappears without requiring a migration.

## Alternatives considered

* **Keep `ADR-0304`'s persistent left column.** Rejected: it puts the title and
  body on different axes and makes navigation compete with writing.
* **Remove the outline entirely.** Rejected: long documents still need a map,
  and the existing tree, current-section tracking and jump path are valuable.
* **Make the outline a rounded floating card.** Rejected at rest because it adds
  a second heavy surface beside the page. The temporary open layer uses a
  sheet edge and shadow instead of card chrome.
* **Let the directory reflow the text while open.** Rejected: the text would
  move under the reader and the title and body would separate again.
* **Keep `outlineFolded` for compatibility.** Rejected: with no persistent
  column, the value has no observable meaning. Ignoring the retired key is the
  safe compatibility behavior.

## Compliance

* `DocumentSurface.tsx` keeps the leading rail absolute and outside document
  width arithmetic.
* `OutlinePane.tsx` owns transient open state and the desktop navigation layer.
* `OutlineRail.tsx` is transparent and 28px wide.
* `OutlineSheet.tsx` draws the compact and phone directory.
* `workspace-settings.ts` no longer declares, defaults or parses
  `outlineFolded`.
* `document-margins-probe.mjs` proves that title, first editor line and reading
  column share one axis before and after opening the directory; that the rail
  stays in the gutter; that opening changes no document geometry; and that the
  layer has an opaque surface and single-edge separation.
* `page-alignment-probe.mjs` proves that every page title aligns with the first
  editor line with or without an outline.
