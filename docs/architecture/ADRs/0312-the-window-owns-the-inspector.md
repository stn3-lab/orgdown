# ADR-0312: The Window Owns the Inspector

* **Status**: Superseded by `ADR-0313`; retained as a record of the Craft study
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: `ADR-0311`
* **Revises**: The document-margin placement in `ADR-0283`, `ADR-0308` and
  `ADR-0309`
* **Scope**: `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/app/styles/index.css`,
  `packages/design-tokens/src/tokens.css`, `scripts/craft-window-probe.mjs`,
  `docs/design-system.md`, `docs/design/visual-thesis.md`,
  `docs/research/craft-ui-study.md`

> **Retired probe**: `scripts/craft-window-probe.mjs` measured the visual
> adoption recorded here. `ADR-0313` superseded that adoption, so the probe was
> removed. Use `scripts/shell-geometry-probe.mjs` for the current prototype
> frame and `scripts/document-margins-probe.mjs` for the material margin.

## Context

Craft's right inspector is part of the window composition. It starts below the
window chrome, runs to the bottom edge and stands to the right of the complete
work plane. It is not a column inside the paper and it is not a card with its own
outer margin.

OrgDown had copied the material relationship but not the ownership boundary. Its
document margin lived inside the paper, competed with the page width and could
leave an empty column when a page had nothing to place there. The measured Craft
window shows a different contract:

* at 1451x1034, the rail is 290px, the chrome is 52px, the work plane and paper
  are `290,52 865x982`, and the inspector is `1155,52 296x982`;
* at 880x700, the rail is 240px, the paper is 344px and the inspector is 296px;
* at 640x700, the rail is gone, the paper is `8,60 328x632` and the inspector
  returns at `344,52 296x648`;
* at 600x700, both the rail and inspector are gone and the paper expands to
  `8,60 584x632`.

## Decision

### 1. The shell mounts the inspector when a page occupies it

The window owns one full-height inspector column with
`--app-context-width`, currently 296px. A document surface registers whether it
has context to place there. An unoccupied inspector is not rendered, so a page
without material does not reserve an empty column.

The page portals its material into the mounted column. The reading surface,
scrollport, title and editor remain in the paper. The inspector starts below the
52px window chrome rather than beside it.

### 2. The inspector is window geometry, not a margin inside the paper

The inspector has no outer card radius or page gutter. Its content inset is
6px on the left and 16px on the right at the reference width, placing a material
card 16px from both inspector edges. The paper and work plane share the same
origin above 650px.

The document keeps its 672px maximum reading measure when the remaining paper
can hold it. When the inspector and rail leave less width, the document uses the
available paper width instead of creating a sideways scrollbar. The window
composition takes precedence over preserving a wider measure at every viewport.

### 3. The responsive ranges follow the observed application

* Below 650px, the rail is absent and the paper keeps an 8px inset.
* From 650px through 899px, the rail is 240px.
* From 900px upward, the rail is 290px.
* The inspector is absent at 600px and below.
* The inspector is present from 601px through 649px, after the rail has folded.
* It is absent again from 650px through 849px, where the material sheet is the
  fallback.
* It returns from 850px upward.

The material control is hidden while the inspector is visible. It remains the
fallback in the ranges where the inspector is folded.

## Consequences

* At 1451px the shell reproduces the measured Craft boxes and 16px paper radius.
* At 880px the paper is 344px beside a 296px inspector.
* At 640px the rail folds, the inspector returns and the paper keeps its 8px
  inset.
* At 600px the paper claims the width of both folded columns.
* A page without document material never reserves 296px for an empty inspector.
* `ADR-0311`'s claim that the reading measure is always a floor is withdrawn.
  The window column is fixed; the paper takes the remaining width.

## Alternatives considered

* **Keep document material inside the paper.** Rejected: it preserves the old
  competitor for reading width and cannot reproduce Craft's full-height
  inspector.
* **Reserve the inspector on every route.** Rejected: an empty 296px column is
  not quiet space, it is a permanent loss of paper.
* **Use one desktop breakpoint.** Rejected: Craft folds the rail at 650px and
  returns the inspector at 601px and 850px; one breakpoint leaves the 600px and
  650px edges wrong.
* **Let the paper keep a 672px floor and scroll sideways.** Rejected: the window
  would gain a horizontal scrollbar and no longer match the reference
  composition.

## Compliance

* `Layout.tsx` owns the inspector slot and only mounts it when a page registers
  occupancy.
* `DocumentSurface.tsx` portals document material into that slot and keeps the
  paper independent of the inspector.
* `craft-window-probe.mjs` checks the 1451px reference, 14 responsive sizes and
  the 600/601, 649/650, 849/850 and 899/900 boundaries.
* `document-margins-probe.mjs` checks that the window inspector preserves the
  page axis and that the sheet returns only where the inspector is folded.
* `theme-toggle-probe.mjs` and `shell-boundary-probe.mjs` check the 290px rail,
  52px chrome, material planes and 16px paper.
