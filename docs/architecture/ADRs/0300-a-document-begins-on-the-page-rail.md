# ADR-0300: A Document Begins on the Page Rail

* **Status**: Accepted, revised by ADR-0301, ADR-0303 and ADR-0316
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0298` (a document title stays in content; the local title
  offset does not)
* **Scope**: `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`, `packages/design-tokens/src/tokens.css`,
  `scripts/page-alignment-probe.mjs`, `docs/design-system.md`

## Context

`ADR-0298` correctly removed the repeated destination title, but it left the
document title on a second, page-local axis. The editor's fold and block
controls occupy 1.8rem before the first character, so the title was given the
same indent. The title then aligned with the editor text while beginning almost
30px to the right of every other page's content.

That is internally consistent and visually wrong. A reader moving from the rail
to a note sees the document's identity start somewhere no other surface starts.
On a phone the additional shift is larger than the page gutter itself, so the
title reads as an indented label rather than the first line of the document.

Removing the title is not the answer. The rail and phone bar name a destination,
but they do not name which document inside 文稿 is open. The document title is
the object's identity and remains content. What must disappear is its
title-bar-like displacement.

## Decision

### 1. A document title is content, not a title bar

`DocumentSurface` keeps the title in the scrolling body and gives it no sticky
position, enclosing panel or page-level reserve. It is the document's first
readable object, followed by its metadata and writing.

### 2. Every page begins on the same rail

The structural page rail remains `--app-page-gutter`. A document title,
document body and working page body all begin there. No document receives a
local text-leading offset.

### 3. Editor controls occupy the margin, not the document origin

The note editor is offset left by `--app-editor-gutter-width`, exactly the width
of its fold and block gutters. The gutters occupy that offset and the editor's
text returns to the page rail.

At widths of 760px and below the pointer-only gutters are hidden and the offset
is removed. Folding and block movement remain available where their input
devices exist; a phone does not pay reading width for controls it cannot use.

### 4. The visual test is the rendered glyph edge

The title, first editor line and page body are accepted only when their rendered
text edges differ by at most 2px. The title's outer box is not evidence when its
font bearing can make an equal box look unequal.

## Consequences

* The document title no longer looks like an indented title bar.
* Every surface now starts on one visible vertical line.
* Note text keeps the same line length as the title without sacrificing the
  desktop fold and block controls.
* Phone documents gain nearly 30px of reading width and lose only pointer-only
  gutter controls.
* A future editor or document surface must place its controls outside the text
  origin rather than introduce another title offset.

## Alternatives considered

* **Delete the document title.** Rejected: navigation names 文稿, not the open
  document, and the title is part of the object being read.
* **Keep the title offset but reduce it.** Rejected: it preserves a second page
  origin and only changes which screenshot looks least wrong.
* **Remove the editor gutters everywhere.** Rejected: fold and block controls
  are useful with a pointer, and they can live in the margin without moving the
  text.
* **Use an absolute overlay for the gutters.** Rejected: the controls would lose
  their line-aligned hit areas and would be harder to keep in sync while
  scrolling.

## Compliance

* `DocumentSurface.tsx` adds no leading padding to the document heading.
* `NotePage.tsx` offsets the editor shell and removes that offset with the
  pointer gutters below 760px.
* `packages/design-tokens/src/tokens.css` names the editor gutter width rather
  than a document-title leading.
* `scripts/page-alignment-probe.mjs` compares the document title, first editor
  line and page rail at 390, 1024, 1180 and 1440px.
