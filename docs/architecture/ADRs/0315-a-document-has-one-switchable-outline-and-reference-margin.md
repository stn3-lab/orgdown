# ADR-0315: A Document Has One Switchable Outline and Reference Margin

* **Status**: Superseded by `ADR-0325`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0060`, `ADR-0078`, `ADR-0092`, `ADR-0108`, `ADR-0304`,
  `ADR-0306`
* **Scope**: `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/widgets/document-margin-panel/`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `scripts/document-margins-probe.mjs`, `scripts/reference-rail-probe.mjs`,
  `docs/design-system.md`, `docs/research/craft-ui-study.md`

## Context

The document had accumulated several navigation surfaces over time: a left
gutter outline, an expandable outline layer, and a right material margin. Each
had a defensible local reason, but together they made the same document ask the
reader to learn more than one navigation shape. The user also had to find the
outline in the body before learning where its sections were.

Craft's document sidebar changes its subject without changing its frame. The
same interaction is a better fit for OrgDown's plain-text document: the outline
and the references are two readings of the same document margin.

## Decision

### 1. One right-hand margin owns both readings

A note's desktop margin is a single `DocumentMarginPanel` with two tabs:

* 大纲;
* 引用, with the reference count.

The panel is `--app-context-width` (288px) in both modes. Switching modes does
not change the margin's width, the reading column's width or the title's x-axis.

### 2. The outline is the default on every open

The panel mounts under a key derived from the note slug. Opening a fresh note,
or navigating to another note, starts in 大纲. The mode is transient UI state,
not a workspace preference; there is no durable "last side panel mode".

### 3. References take the same frame

The 引用 mode contains the existing paragraph-anchored `ReferenceRail`. The
reference model, card placement, current-line marking, stale-document wording
and connector behaviour remain unchanged. The panel itself does not introduce a
second reference list or a second material store.

### 4. The compact fallback remains

Below `min-[1180px]` the permanent margin is not drawn. The existing outline
entrance and material sheet remain the fallback, sharing the same `NoteOutline`
tree and material components. The fallback is not a second model.

### 5. A note does not also draw a left gutter outline

The note page does not draw the former `OutlineRail` / expanded left layer in
addition to the switchable right margin. `OutlinePane` and `OutlineRail` remain
available for surfaces that need their older standalone form, but the note's
navigation is the one margin.

## Consequences

* A newly opened note immediately shows its outline.
* The body no longer needs an embedded outline or a left navigation column.
* References are one deliberate switch away rather than a second simultaneous
  column.
* The reading measure stays stable while the reader changes modes.
* A note can use its whole body width for writing once the compact fallback is
  active; the mode does not become a permanent layout setting.
* The older outline rail remains an available primitive but is not the note's
  default composition.

## Alternatives considered

* **Keep outline and references side by side.** Rejected: it makes two reading
  aids compete for height and forces the writing column to give up width.
* **Put the switch inside the document body.** Rejected: navigation should not
  become content the writer has to scroll past.
* **Remember the last mode.** Rejected: a document opening on references hides
  the map a reader most often wants first, and the extra persisted state has no
  product value.
* **Make the outline a modal only.** Rejected: the margin is useful at ordinary
  desktop widths and the temporary layer had a weaker reading relationship with
  the text.

## Compliance

* `DocumentMarginPanel` keeps the same `aside` node across mode switches and
  exposes `data-document-sidebar-mode="outline|references"`.
* `NotePage` keys the panel by the current note slug and passes the existing
  outline and reference nodes.
* `DocumentSurface` keeps the margin in the same card and only draws it at the
  desktop breakpoint.
* `DocumentMarginPanel.test.tsx`, `NotePage.test.tsx`,
  `scripts/document-margins-probe.mjs` and
  `scripts/reference-rail-probe.mjs` cover default mode, switching, geometry,
  compaction and the reference state.
