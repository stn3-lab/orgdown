# ADR-0327: Evidence Uses Shared Identity, Not Drawn Connectors

* **Status**: Accepted, superseded in part by `ADR-0330`
* **Date**: 2026-11-06
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0324`, `ADR-0326`
* **Scope**: `apps/web/src/features/note-references/`,
  `apps/web/src/features/document-metadata/`,
  `apps/web/src/features/org-editor/`,
  `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/shared/lib/dom/evidence-hover.ts`,
  `apps/web/src/app/styles/index.css`, `docs/design-system.md`

> **Superseded in part:** `ADR-0330` keeps shared identity and hover feedback
> for references. Document information is no longer paired with a margin card;
> it is edited at its own source range.

## Context

References and document information share one evidence margin. An earlier
version drew an SVG connector from every source mark to its card. The prose and
the margin scroll on the same page but are measured by different layout paths,
so the connector could trail the text by a few pixels. Adding more connectors
made that small mismatch more visible than the relationship it was meant to
explain.

The source marks themselves already carry enough meaning:

* a point mark says that a citation or component has a card;
* a segment mark says that a run of frontmatter or another passage has a card;
* colour separates references, information and future comments.

## Decision

1. Do not draw connector lines between the prose and the evidence margin.
2. Give every source mark and its card the same stable `data-evidence-key`.
3. On pointer hover, breathe the source point or segment line and run a colour
   sweep around the matching card border. The two animations start from one
   shared hover state.
4. Keep the vertical relationship through placement, not geometry. A card is
   positioned beside its source when possible, and the rail favours alignment
   with the card nearest the viewport centre when several cards are dense.
5. Point and segment marks remain distinct. A point is a compact dot; a segment
   is a full reading-width rule with a visible disclosure affordance.
6. Preamble information remains one segment card. A body keyword, drawer,
   image, table or delimited block owns a card anchored to the component it
   describes.
7. The editor keeps source ownership. Hover decoration never changes text,
   selection, folding or the rendered value of a decorated span.

## Consequences

* The evidence layer no longer needs cross-layer geometry or synchronous layout
  measurement while scrolling.
* Scroll differences can no longer make a connector point at the wrong line.
* Dense margins communicate ownership through hover rather than through a fan
  of overlapping paths.
* Cards still need useful vertical placement. The rail therefore measures cards
  near the viewport, but it does not draw the measurements as lines.
* Users discover the relation by pointing at either side. This is deliberate:
  the default reading surface stays quiet, and the relation becomes explicit
  only while it is being asked about.

## Alternatives considered

* **Keep connectors and accept small drift.** Rejected: the drift becomes the
  most noticeable part of the design once several connectors are visible.
* **Keep one connector per paragraph.** Rejected: it cannot identify which card
  owns which citation when a paragraph contains several.
* **Hide hover feedback as well.** Rejected: then the relationship between text
  and margin would have no visible expression at all.
* **Show every relationship continuously.** Rejected: it turns the reading
  margin into persistent chrome and competes with the prose.

## Compliance

* `data-evidence-key` and `data-evidence-hovered` are defined in
  `shared/lib/dom/evidence-hover.ts`.
* `ReferenceRail` renders cards only; it draws no SVG connector path.
* `MarginAnnotationCard` receives the card-side hover state and exposes the
  border sweep.
* Editor point widgets expose the source-side hover state. Document information
  is inline source after `ADR-0330` and has no card-side hover partner.
* `ReferenceRail.test.tsx` asserts that no material or information connector is
  rendered while both sides still share one evidence key.
