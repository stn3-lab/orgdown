# ADR-0297: Every Page Shares One Reading Rail

* **Status**: Superseded by ADR-0298
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/`, `packages/design-tokens/src/tokens.css`,
  `scripts/page-alignment-probe.mjs`, `docs/design-system.md`

## Context

> **Superseded.** `ADR-0298` removes the repeated destination title and the
> global title-leading reserve this decision introduced. The shared structural
> gutter and visual-edge acceptance survive; the one reading rail does not.

Pages had converged on a shared width, but not on a shared origin. The content
column was centred independently for each width mode, while titles received
page-local insets to clear a timeline track, task checkbox, editor gutter or
document fold control. Each adjustment could look correct in isolation. Together
they made every page reinterpret where the page began.

The failure became visible when moving between routes or changing window width:
the title, the first line of primary text, the metadata and the open-document
tab could each stand on a different edge. A fixed per-page pixel value only
repaired one width and one composition; it did not establish a page system.

## Decision

### 1. One rail defines the page origin

Every page uses `PageContentColumn` from `PageFrame.tsx`. The column is anchored
to the left side of the work card with `mr-auto`; it is not independently
centred by each page or width mode.

The reading rail is:

```text
page gutter + --app-page-leading
```

`PageHeading`, `DocumentSurface`, `PageBody` and page-authored titles place
their first primary glyph on this rail. Metadata and the first line of primary
body text use the same coordinate.

### 2. Width changes the right edge, never the origin

`measure`, `wide`, `full` and `with-margin` may change how much room a page has
on the right. They do not move the title or the first primary glyph. A wider
window adds working space to the right rather than sliding the page's identity
across the card.

### 3. Leading affordances occupy the reserved rail space

An affordance that precedes the text does not push the text and title
separately. It occupies the space before the shared rail:

* the journal's time track;
* a task's checkbox;
* a document's fold or block gutter.

The rail stays fixed whether the affordance is present or absent. A page must
not add a local `titleInset` prop or a one-off title padding to compensate for
its own body.

### 4. The rule is absolute in layout and optical in acceptance

The layout coordinate is fixed: the same gutter and leading token produce the
same page origin. The acceptance check is nevertheless the rendered edge of the
first primary glyph, not the outer container box. Font bearing, controls and
affordances can make equal boxes look unequal.

The measured difference between a page title and its first primary text, and
the spread of titles across routes, must be at most 2px.

### 5. Shared primitives own the rail

`PageHeading`, `PageBody`, `DocumentSurface` and `PageContentColumn` carry the
rail rule. Page code should consume those primitives rather than reproduce
their geometry. Width mode is a layout decision; page origin is not.

## Consequences

* Every working page has one stable masthead edge on phone, compact, Mac and
  desktop widths.
* The journal, notes, note detail, canvas, tasks, insight, settings and other
  pages can change their right-side composition without changing where a reader
  starts scanning.
* Wider pages intentionally keep whitespace on the right instead of re-centring
  their origin. The composition must earn that space through content, not by
  moving the masthead.
* A page-local alignment exception is now evidence that the page is bypassing
  the shared frame, not a normal styling choice.
* Cross-page alignment is regression-tested instead of judged one screenshot at
  a time.

## Alternatives considered

* **Keep per-page optical insets.** Rejected: they compensate for independently
  centred columns and drift whenever content or viewport width changes.
* **Align only outer container boxes.** Rejected: a title can meet a container
  edge while sitting visibly left of every body line after its leading
  affordance.
* **Centre each width mode and measure an inset at runtime.** Rejected: runtime
  measurement can correct a rendered difference, but it preserves two competing
  layout origins and makes the correct result depend on measurement timing.
* **Use one fixed width for every page.** Rejected: boards, canvases and
  settings need different right-side capacity. The rail unifies the origin, not
  the composition.

## Compliance

* `scripts/page-alignment-probe.mjs` checks every route at 390, 1024, 1180 and
  1440px. For each route it compares the rendered title, metadata, tab and first
  primary text edge; for each viewport it also asserts that title spread across
  routes is at most 2px.
* `apps/web/src/shared/components/layouts/PageFrame.tsx` includes the leading
  reserve in `measure` and `with-margin`, and applies the rail in `PageHeading`
  and `PageBody`.
* `apps/web/src/shared/components/layouts/DocumentSurface.tsx` has no
  page-local title inset API.
* `docs/design-system.md` describes the shared rail, the role of leading
  affordances and the 2px rendered-edge acceptance criterion.
