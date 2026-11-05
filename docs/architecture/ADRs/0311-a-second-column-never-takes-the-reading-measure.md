# ADR-0311: A Second Column Never Takes the Reading Measure

* **Status**: Superseded by `ADR-0312`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0283`, `ADR-0304` and `ADR-0308`
* **Scope**: `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`, `scripts/document-margins-probe.mjs`,
  `docs/design-system.md`, `docs/design/visual-thesis.md`,
  `docs/research/craft-ui-study.md`

## Context

Craft's right inspector is visually separate from the document. Its presence
does not turn the writing surface into a narrower page with a sidebar carved
out of it. OrgDown copied the relationship between a reading surface and
context, but the document margin was still allowed to shrink the reading
column once both were visible.

At 1440px the rendered document was 634px wide instead of the declared 672px
measure. At 1280px, where the margin first appeared, it was only 474px. The
52px material gap and its connector still measured correctly; the failure was
that the material column had become a competitor for the reading width rather
than context beside it.

## Decision

> **Superseded:** the measurement in this ADR describes the former in-paper
> margin. `ADR-0312` moves the material column into the window composition and
> lets the paper take the remaining width.

### 1. The reading measure is a floor when margin exists

From 1440px upward, the document's reading column keeps its full
`--app-document-measure`. It does not shrink to make room for material.

The material column claims the remaining inline space, up to
`--app-context-width`. At 1440px that is 250px; by 1504px it reaches the full
288px. The visual gap remains 52px, so the connector continues to span exactly
the space between the reading edge and the material edge.

### 2. A sheet appears before the reading measure is sacrificed

Below 1440px, the desktop material margin is not rendered for that document.
The existing 材料 control opens the existing material sheet. This is a change
of surface, not a second material model or a new feature.

The threshold is the viewport at which the current shell can fit the reading
measure, the fixed annotation gap and a useful material column inside the
paper. It is not a claim that 1440 is a universal desktop width.

### 3. Craft is a hierarchy reference, not a width template

Craft can keep a persistent inspector because the inspector is part of its
window composition, not a panel inside its text measure. OrgDown keeps its
document-specific margin, but applies the same hierarchy rule: context may
stand beside the document; it may not redefine the document's reading size.

## Consequences

* At 1440px the title, prose and table retain one 672px reading column.
* The material margin narrows from 288px to 250px at that width, then grows to
  288px when room returns.
* Between 1180px and 1439px, material uses the sheet instead of reducing the
  reading column to an unusable width.
* The material connector remains a 52px relation between the reading edge and
  the margin; it never crosses the writing.
* A future change to the rail, paper inset or reading gap must update the
  1440px layout acceptance rather than hiding the loss inside a smaller flex
  column.

## Alternatives considered

* **Keep shrinking the reading column.** Rejected: it contradicted the page's
  declared measure and reduced the text to 474px at 1280px.
* **Keep the full 288px margin at every desktop width.** Rejected: the current
  paper cannot hold 672px of text, a 52px gap and a 288px inspector at 1440px
  without crossing the paper edge.
* **Widen the paper by removing Craft's work-plane inset.** Rejected: that
  would weaken the window's material hierarchy to preserve an inspector width.
* **Rebuild the margin as a permanent inspector outside the paper.** Rejected:
  it is a shell-level composition change and would weaken the line-to-material
  relation this product owns.

## Compliance

* `DocumentSurface.tsx` gives the reading column a fixed measure at 1440px and
  lets the margin consume only residual width.
* `NotePage.tsx` shows the 材料 control below the desktop margin threshold.
* `document-margins-probe.mjs` verifies the 672px reading measure at 1440px and
  1360px, the sheet fallback at 1360px, the fixed 52px connector, and the same
  reading rail at 1180, 1024 and 390px.
* `reference-rail-probe.mjs` verifies that the caret paragraph still owns its
  material group at the margin and sheet widths.
