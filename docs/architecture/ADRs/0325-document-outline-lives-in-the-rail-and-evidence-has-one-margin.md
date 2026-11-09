# ADR-0325: A Document's Outline Lives in the Rail, and Evidence Has One Margin

* **Status**: Accepted, revised by `ADR-0326` and superseded in part by
  `ADR-0330`
* **Date**: 2026-11-05
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0315`, `ADR-0323`
* **Scope**: `apps/web/src/features/note-outline/`,
  `apps/web/src/widgets/app-sidebar/`,
  `apps/web/src/widgets/document-margin-panel/`,
  `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/pages/NoteSurfacePage.tsx`,
  `apps/web/src/shared/components/layouts/`,
  `scripts/document-margins-probe.mjs`,
  `scripts/page-alignment-probe.mjs`,
  `scripts/reference-rail-probe.mjs`, `docs/design-system.md`

> **Superseded in part:** `ADR-0330` keeps the outline in the rail and keeps a
> single right margin, but that margin now carries references rather than
> document information.

## Context

The document margin had accumulated three tabs: 大纲 / 引用 / 信息. The outline
was useful, but it occupied the same narrow column as the evidence that explains
the document, so a reader could not see both the shape of the text and what the
text was made from. At the same time, the window rail already changed its
subject for each first-level destination. A document is another subject, and its
outline is the natural map for that subject.

References, document information and future comments now share the compact
margin-card shell (`ADR-0324`). Keeping them behind tabs preserves a distinction
the visual language no longer makes and makes the reader switch modes to find
evidence that belongs to the same passage.

The material canvas was still reachable through a document view switch. It is
not part of the current product direction, and leaving the switch in place makes
the document look like two products sharing an address.

## Decision

1. An open document publishes its outline to the window rail. The rail replaces
   the 文稿 quick links with 大纲 while a document is open; the same outline is
   available in the compact drawer. The note page remains the owner of the
   editor operation that moves the caret. Outline text shares the static
   navigation's text axis; the active marker is inset and never shifts a row
   left. When the active heading changes, the rail scrolls that row into view.
2. The document's right margin is an evidence margin, not a tabbed reading. It
   shows references and document information together, in one column, using the
   shared card language. Future comments use the same column.
3. The outline is not drawn in the right margin and the note page does not add a
   second outline entrance. `OutlineSheet` may remain as a compact primitive,
   but the note's current composition uses the rail.
4. Reference cards keep their paragraph-anchored placement. Information cards
   keep their source-scoped card stack. The evidence margin may give each kind
   its own compact section and scroll region, but it must not reintroduce a tab
   switch between them.
5. The material canvas is temporarily withdrawn from the product. `?view=canvas`
   redirects to the document body while preserving the rest of the query. The
   canvas source and its isolated tests remain in the repository so restoring it
   does not require reconstructing its model.

## Consequences

* Opening a document makes its structure visible in the navigation column,
  where the reader already looks for destinations.
* References and information are discoverable without a mode switch, and the
  right margin no longer competes with the outline.
* The rail now has two notes-specific states: quick links on the document list,
  and the open document's outline on a document page.
* The compact drawer and the desktop rail share the same outline producer, so
  they cannot drift into different navigation models.
* The right margin has less height for each evidence kind when both are
  present. Each section owns a bounded scrollport instead of hiding one kind
  behind a tab.
* Old canvas links remain usable as document links; the canvas model is not
  deleted, but it is not reachable from the product UI.

## Alternatives considered

* **Keep the outline in the right margin and add a fourth evidence tab.**
  Rejected: it restores the mode switching this decision removes and leaves the
  rail without the document subject it should carry.
* **Place the outline in the document body.** Rejected: the body is the writing
  surface; navigation must not become content the writer scrolls through.
* **Show every evidence kind in one unbounded stream.** Rejected for now:
  reference cards are paragraph-positioned, while information cards are
  source-scoped. The two placement models stay separate until a shared anchor
  model can preserve both.
* **Delete the canvas implementation.** Rejected: withdrawing a product entry
  is reversible; deleting a working model and its tests is not.

## Compliance

* `NoteOutlineProvider` holds the outline published by the mounted note, and
  `AppSidebar` consumes it only on a note detail route.
* `NotePage` publishes the same `NoteOutline` tree and the `jumpToSection`
  operation to the rail; it no longer renders `OutlineSheet` or an outline tab.
* `DocumentMarginPanel` has no tabs or `DocumentMarginMode`; it exposes the
  evidence view with `data-document-sidebar-mode="evidence"` and renders both
  references and information when present.
* `NoteSurfacePage` with `?view=canvas` redirects to the same note body and
  preserves the remaining query.
* `NotePage.test.tsx`, `AppSidebar.test.tsx`,
  `DocumentMarginPanel.test.tsx` and `NoteSurfacePage.test.tsx` cover the new
  rail publisher, evidence composition and withdrawn canvas address.
