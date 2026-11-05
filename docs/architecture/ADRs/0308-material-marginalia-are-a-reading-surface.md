# ADR-0308: Material Marginalia Are a Reading Surface, Not a Card Stack

* **Status**: Accepted
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0290` §5 and `ADR-0307` §1
* **Scope**: `apps/web/src/features/note-references/`,
  `packages/design-tokens/src/tokens.css`, `scripts/reference-rail-probe.mjs`,
  `docs/design-system.md`, `docs/design/visual-thesis.md`

## Context

`ADR-0307` removed the panel around a desktop paragraph group, but each material
inside it was still a bordered, filled card. The result was a quieter sidebar
than before, but still a stack of app objects rather than marginalia. At the
same time, the connector existed only across a 24px gap and every connector had
the same emphasis. The unique product relationship — the caret paragraph owning
the evidence beside it — remained less visible than the cards.

Three compositions were reviewed against the same normal-density note, caret
position and viewport: a margin annotation, a continuous evidence ledger and a
single active evidence group. The ledger read as a table. The single group lost
the document's material map. The margin annotation preserved both the overview
and the live relationship.

## Decision

### 1. Desktop material is written in the margin

The desktop rail uses flat material rows:

* no card fill, border box, radius or shadow;
* one bottom hairline between materials;
* the group's two-pixel spine remains the ownership marker;
* the source arrow remains the only object-level action.

The phone and compact sheet keep the panel treatment. A sheet has no spatial
connector, so each material must remain a distinct object in a vertical list.

### 2. The active connector reaches across the margin

The margin gap is 52px, matching the space a real marginal note needs. The
connector spans that full gap. Resting connectors use the subtle border colour;
the connector owned by the caret paragraph uses the brand accent and gains one
small anchor dot at the reading edge.

All visible groups keep a connector. This is a document map, not a hover effect.
Only the caret group may use the accent.

### 3. This is a presentation rule, not a second material model

`MaterialGroup` continues to derive both readings from the same group and the
same order. `MaterialCard` chooses only its surface: `annotation` in the rail,
`panel` in a sheet. Placement height, ordinals, source links, stale-index copy
and caret ownership remain shared.

## Consequences

* The material margin reads as evidence attached to prose, not as a second
  sidebar.
* One live relationship is visible without turning other evidence into noise.
* The sheet remains tappable and explicitly grouped on narrow screens.
* The document is 28px wider because the gap grew from 24px to 52px.
* Material rows still have fixed heights, so rail placement remains exact.

## Alternatives considered

* **Keep the cards and only remove their group panel.** Rejected: the cards
  themselves still carried the visual weight.
* **Use a continuous ledger for the whole margin.** Rejected: horizontal rules
  made the evidence read as a table detached from the prose.
* **Show only the active paragraph's material.** Rejected: the margin also works
  as a map of what the document cites.
* **Use the accent on every connector.** Rejected: all relationships would then
  appear active, which is the same as none.

## Compliance

* `MaterialCard.tsx` exposes `data-material-surface` and has no raised surface in
  annotation mode.
* `MaterialGroup.tsx` chooses the surface from the form it is rendering.
* `ReferenceRail.tsx` spans `--app-document-margin-gap`, accents only the
  caret-owned connector and draws one anchor at the reading edge.
* `ReferenceRail.test.tsx` proves that only the caret group owns the active
  connector and anchor.
* `reference-rail-probe.mjs` and `document-margins-probe.mjs` verify the relation
  and absence of horizontal overflow at desktop, Mac and phone widths.
