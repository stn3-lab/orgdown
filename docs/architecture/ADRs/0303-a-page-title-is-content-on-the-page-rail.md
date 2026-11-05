# ADR-0303: A Page Title Is Content on the Page Rail

* **Status**: Accepted, revised by ADR-0316
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0298`, `ADR-0300`
* **Scope**: `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/`, `scripts/page-alignment-probe.mjs`,
  `scripts/type-scale-probe.mjs`, `docs/design-system.md`,
  `docs/design/typography.md`

## Context

`ADR-0298` removed the destination name from working pages so that navigation
would not be repeated in sticky chrome. The reaction to that rule went too far:
the working pages lost their visible title as well, while documents kept one.
Routes then opened either with a heading or with a count, filter or first row,
and the same application had two different answers to the question "where does
the page begin?"

The missing title also made visual alignment impossible to judge across routes.
An accessible `sr-only` heading satisfies document structure, but it cannot
establish a visible reading origin. A document title at one x-coordinate and a
working page's first text at another is not a shared page frame.

## Decision

### 1. Every destination has one visible `h1`

Every route renders exactly one visible `h1`. Working pages use `PageIdentity`;
documents use the title element inside `DocumentSurface`. The heading is the
destination's name, not a repeat of a toolbar label, and it is the first content
object on the page.

### 2. The title scrolls as content

The title is never sticky, never enclosed in a title bar and never placed in
window chrome. It scrolls with the page. A document's metadata, view switch and
actions follow it in the same content block.

### 3. Titles share the page rail

`PAGE_TITLE_CLASS` is the one type contract for visible page and document
titles. `PageIdentity` and `DocumentSurface` place the title at the shared page
gutter; no route supplies a local title inset.

An outline may not move the title, first writing line or reading measure. It
rests in the page gutter and opens over the paper as temporary navigation
(`ADR-0306`). This keeps the page identity and reading axis stable when a long
note earns an outline.

### 4. Acceptance is the rendered glyph edge

The structural column and the rendered text edge are both checked. The
acceptance criterion is the first visible glyph, not the outer container box:
titles across routes, a document title, its first body line and the page body
must share an origin within **2px**.

## Consequences

* A route always opens with a name, not with a control or a count.
* The title no longer competes with a sticky strip or a toolbar for vertical
  space.
* A directory can appear without making the document look like a different page.
* A future page that omits its visible title, or adds a local title offset, is
  visibly and programmatically non-conforming.

## Alternatives considered

* **Keep working-page titles hidden.** Rejected: accessibility structure is not
  a visible page identity, and the application loses a common reading origin.
* **Restore a sticky title bar.** Rejected: it repeats navigation, consumes
  every reader's height and separates the title from the content it names.
* **Align only outer boxes.** Rejected: font bearing and inset controls can
  leave equal boxes with visibly unequal text.
* **Let the outline shift the title with the body.** Rejected: the directory
  changes reading width, not the page's identity.

## Compliance

* `PageFrame.tsx` exports the shared `PAGE_TITLE_CLASS`, and `PageIdentity`
  renders a visible `h1`.
* `DocumentSurface.tsx` keeps the title in the scrolling content and never
  applies a title inset.
* `scripts/page-alignment-probe.mjs` checks one visible `h1` per route and a
  2px rendered-edge tolerance at phone, compact, Mac and desktop widths.
* `scripts/type-scale-probe.mjs` checks the phone `30/36` and wide `34/37`
  title pairs.
* `docs/design-system.md` and `docs/design/typography.md` describe the visible
  title as the normative page identity.
