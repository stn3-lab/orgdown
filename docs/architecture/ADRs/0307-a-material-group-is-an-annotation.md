# ADR-0307: A Material Group Is an Annotation, Not a Panel

* **Status**: Accepted
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0290` §2 and §5
* **Scope**: `apps/web/src/features/note-references/`,
  `scripts/reference-rail-probe.mjs`, `scripts/document-margins-probe.mjs`,
  `docs/design-system.md`, `docs/design/visual-thesis.md`

## Context

`ADR-0290` correctly moved material beside the paragraph that quotes it, but
drew each paragraph as a bordered panel containing a second row of bordered
cards. The group therefore repeated the material's surface and added a
`第 N 段 · N 份材料` heading to a relationship the connector had already drawn.

On the desktop the result read as a card stack in a sidebar. The unique
relationship, a live sentence owning its evidence, became quieter than the
containers around it. On a phone, however, the cards are a list in a sheet;
there is no spatial connector to say which paragraph a group belongs to.

## Decision

### 1. The desktop group is a margin annotation

On the desktop rail, a paragraph group has:

* no surrounding panel fill, border or radius;
* no paragraph heading or material count;
* one two-pixel left spine;
* the material cards themselves;
* the existing connector from the paragraph to the spine.

The spine uses the quiet border colour while resting and the brand accent when
the caret paragraph owns the group. The active state is a line, not a filled
panel: the annotation remains part of the margin instead of becoming a
selected card.

### 2. The sheet keeps its explicit group heading

The compact and phone sheet keeps the group surface and its `第 N 段 · N 份材料`
heading. In a vertical list with no spatial origin, that label carries
information; removing it would make grouping depend on memory. The sheet is
titled `材料`, matching the control that opens it.

### 3. One component, two readings of the same group

`MaterialGroup` owns both forms. `showParagraphLabel` chooses whether it draws
the sheet surface and heading or the rail spine. Placement height and the
connector anchor derive from the same choice, so the two forms cannot disagree
about where a card begins.

## Consequences

* The desktop margin no longer looks like a second sidebar of nested cards.
* The connector and spine, rather than a repeated paragraph caption, carry the
  desktop relation.
* The phone keeps enough context to distinguish groups.
* The material card remains the smallest unit; its kind, title and quotation do
  not change between desktop and phone.
* The rail has no `段落旁 · N 份材料` summary. The column is identified by its
  contents and by its accessible name.

## Alternatives considered

* **Keep the outer panel and remove only its heading.** Rejected: the nested
  panel would still read as a card stack and compete with the cards.
* **Remove the group heading everywhere.** Rejected: the phone sheet has no
  connector, so its groups would become ambiguous.
* **Give the rail group a selected fill.** Rejected: the live line should mark
  one relationship along the margin, not turn the evidence into a selected
  panel.
* **Draw a separate annotation label outside each group.** Rejected: the label
  repeats what physical alignment already says and adds another object to the
  first screen.

## Compliance

* `MaterialGroup.tsx` renders a labelled surface for the sheet and a bare spine
  for the rail.
* `materialGroupHeight` accounts for the presence or absence of the surface and
  heading; the placement arithmetic uses the rail form.
* `ReferenceRail.tsx` draws no column summary and anchors its connector to the
  first card.
* `MaterialSheet.tsx` is titled `材料` and retains explicit paragraph groups.
* `ReferenceRail.test.tsx` proves that the desktop rail has no repeated
  paragraph heading and count.
* `material-card.test.ts` proves the rail and sheet measure their own chrome.
* `reference-rail-probe.mjs` and `document-margins-probe.mjs` prove that the
  desktop relation and phone sheet still follow the caret paragraph.
