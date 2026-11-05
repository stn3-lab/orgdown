# ADR-0304: A Directory Stands Left of the Document

* **Status**: Accepted, revised by `ADR-0306` and `ADR-0315`
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0290`, `ADR-0303`
* **Scope**: `apps/web/src/features/note-outline/`,
  `apps/web/src/features/note-references/`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`, `scripts/document-margins-probe.mjs`,
  `scripts/reference-rail-probe.mjs`, `docs/design-system.md`

## Context

The outline and the references had been sharing one right-hand column. When a
note contained citations, the outline took 42% of that column above the
materials. The result was neither a clear directory nor a clear material
margin: the outline looked like a card attached to the references, the document
title no longer described the writing column, and the reader had to cross the
page to find the map of the document.

A directory is a map of the text. It belongs beside the text, on the side from
which reading begins. Materials are annotations of individual paragraphs; they
belong in the opposite margin, where a connector can reach the paragraph that
cites them. Sharing a column made two different reading aids compete for height.

## Decision

The left/right separation below remains. Its persistent-column implementation
is revised by `ADR-0306`: the left directory now rests in the page gutter and
opens as a temporary layer rather than taking width from the document.

### 1. The directory is a backgroundless left column

The outline is drawn left of the document. It has no card fill, border, shadow
or enclosing panel. Its heading, tree, current row and indentation guides are
the whole surface. The column is present only when the note earns it.

At widths below `1120px`, where three columns cannot preserve the reading
measure, the directory becomes a sheet opened from the document's controls. The
phone uses the same tree and the same current-section mark.

### 2. Scale decides whether the directory appears

The directory is shown when either condition is true:

* the note has at least **3** non-empty headings;
* the note has at least **1,200** non-whitespace characters.

Either many sections or a long body can make a map useful. A short note with
two sections pays no width for furniture it will not read.

### 3. The right margin is material only

The outline never occupies the right column. The right column contains
paragraph-anchored material, grouped by the paragraph that cites it. A
paragraph group is one quiet surface containing its heading and its material
cards; cards remain the inner surface. The group connector reaches toward the
paragraph in the reading column.

Material groups stay attached to their lines: overlap may push a group by a
small amount, but a group that would drift too far is counted rather than drawn
against the wrong paragraph. Off-screen groups are reported above or below the
window. Mobile uses the same grouping and cards in a sheet.

### 4. Width arithmetic includes the page gutters

The document's available width is the page gutters plus its measure, leading
column and material margin. A directory must not shrink the reading column
behind the user's selected measure. At 1440px, the measured reading column is
**672px** with the directory and material margin both present.

## Consequences

* The outline reads as the document's shape rather than as another card.
* The reader finds the map on the left and the evidence on the right.
* A directory appears only when it saves more navigation than it costs width.
* The material margin has one job and one set of cards across desktop and phone.
* The reading column remains stable at ordinary Mac and desktop widths.

## Alternatives considered

* **Keep the outline in the right column.** Rejected: it competes with material
  for height and puts the map on the wrong side of the reading direction.
* **Make the left directory a card.** Rejected: it adds a second heavy surface
  beside the document and makes the outline look like a floating panel.
* **Show the directory for every note.** Rejected: two headings do not need a
  column, and the space belongs to the text.
* **Show only headings and ignore long text.** Rejected: a long note can lose
  the reader even when it has fewer than three headings.
* **Let the directory reduce the reading measure.** Rejected: layout width must
  absorb the new column instead of silently shrinking the prose.

## Compliance

* `OutlinePane.tsx` and `NoteOutline.tsx` draw a backgroundless left tree.
* `outline.ts` exports the `3` heading and `1,200` character thresholds.
* `DocumentSurface.tsx` places `leading` left of the reading column and `margin`
  in the right column.
* `NotePage.tsx` supplies the left directory only when `shouldShowOutline`
  returns true and keeps `ReferenceRail` in the material margin.
* `MaterialGroup.tsx` is shared by `ReferenceRail.tsx` and `MaterialSheet.tsx`.
* `scripts/document-margins-probe.mjs` checks title, directory, reading column,
  material margin, phone sheets, dark/light appearance and `?side=` documents.
