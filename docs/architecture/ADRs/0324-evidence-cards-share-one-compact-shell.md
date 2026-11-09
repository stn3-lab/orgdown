# ADR-0324: Evidence Cards Share One Compact Shell

* **Status**: Accepted, revised by `ADR-0327` and superseded in part by
  `ADR-0330`
* **Date**: 2026-11-05
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/components/MarginAnnotationCard.tsx`,
  `apps/web/src/features/note-references/`,
  `apps/web/src/features/document-metadata/`,
  `packages/design-tokens/src/tokens.css`, `docs/design-system.md`

> **Superseded in part:** `ADR-0330` removes document information from the
> evidence margin. The shared compact shell still applies to references and
> future comment evidence.

## Context

References and document information both live in the document's right margin.
They answer different questions, but their visual weight had drifted: references
used a short row, information used a multi-section inspector, and neither shared
a compact summary interaction. The margin became slower to scan than the prose it
was meant to support.

The product also expects comments and other evidence kinds to use the same
margin. Introducing a separate card implementation for every future kind would
multiply spacing, hover and expansion rules before those kinds have any content.

## Decision

1. Reference, information and comment evidence use one compact card component.
   The kind changes only a 6px dot, the label ink and one 2px leading edge.
2. A collapsed card shows a kind label, optional meta, one title line and one
   summary line. Reference cards are 68px with a quoted sentence and 50px when
   the label is the whole quotation; information cards use the same shell and
   natural height.
3. Type colour is used only on the source marker and the card's restrained
   accents. The card surface stays the same neutral panel in every kind and in
   both themes.
4. A card may expose one object-level action, such as opening a reference's
   source. The primary body action reveals or activates the annotation. A stale
   object can disable that primary action without removing readable text or the
   source action.
5. Detail is rendered inside the card, below a hairline, with its own maximum
   height and scrollport. Opening detail must not widen the margin or move the
   writing measure.
6. Document information groups remain scoped by document or heading, but each
   scope is one summary card. All information cards start folded; expanding one
   folds the previous card. Activating a source locator expands its owner.
7. Cards retain their existing placement models. Paragraph-owned references
   continue to use line arithmetic; information cards continue to stack in the
   information reading.

## Consequences

* The margin reads as one evidence system rather than two unrelated sidebars.
* More references and metadata scopes fit in the same height, while a selected
  card can still reveal its full detail in place.
* Future evidence kinds can reuse the shell without deciding a new visual
  language. If a kind needs a denser editor, it belongs in the expanded detail,
  not in a new outer card.
* Information is initially less discoverable than an always-expanded inspector.
  The summary line, scope name and locator expansion keep every field one action
  away.
* The shared component must remain presentation-only. Placement, stale-state
  calculation and source writes stay with the feature that owns the evidence.

## Alternatives considered

* **Keep separate reference and information cards.** Rejected: identical radius,
  border, spacing and hover behaviour would keep drifting, and comments would
  create a third copy.
* **Use one card colour per kind.** Rejected: whole-card tints compete with the
  document and make a busy margin read as a dashboard.
* **Open every information scope at once.** Rejected: a long Org header becomes
  a tall form before the reader has asked for any field.
* **Show only a count until the user opens information.** Rejected: the exact
  first fields and line range are useful orientation and cost one line.
* **Put expanded content in a popover.** Rejected: it hides the relation to the
  margin card and adds another dismissible layer to a reading surface.

## Compliance

* `MarginAnnotationCard` owns the shared collapsed and expanded shell and exposes
  the `reference`, `information` and `comment` kinds.
* `MaterialCard` uses the shared shell while preserving the reference card's
  source action, stale behaviour and paragraph placement probes.
* `DocumentMetadataPanel` renders one information card per scope and allows only
  one expanded scope at a time.
* `tokens.css` exposes `--app-margin-reference`,
  `--app-margin-information` and `--app-margin-comment` in both themes.
* Component and feature tests cover compact summaries, expansion, stale
  references and locator-driven information expansion.
