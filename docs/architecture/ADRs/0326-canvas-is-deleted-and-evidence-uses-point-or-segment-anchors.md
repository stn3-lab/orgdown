# ADR-0326: Canvas Is Deleted, and Evidence Uses Point or Segment Anchors

* **Status**: Accepted, revised by `ADR-0327` and superseded in part by
  `ADR-0330`
* **Date**: 2026-11-06
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0325`, `ADR-0323`, `ADR-0324`
* **Scope**: `apps/web/src/features/clusters/`,
  `apps/web/src/pages/ClusterBoardPage.tsx`,
  `apps/web/src/pages/NoteSurfacePage.tsx`,
  `apps/web/src/features/note-references/`,
  `apps/web/src/features/document-metadata/`,
  `apps/web/src/features/org-editor/`,
  `apps/web/src/widgets/document-margin-panel/`,
  `apps/web/src/shared/components/layouts/`,
  `docs/design-system.md`, `docs/architecture/module-map.md`,
  `docs/product/zh-cn/features/F-OE-008.md`,
  `docs/product/zh-cn/features/F-OE-013.md`

> **Superseded in part:** `ADR-0330` keeps the point/segment anchor language
> for references and the inline preamble disclosure. It removes information
> cards and structured metadata rows from the evidence margin.

## Context

`ADR-0325` withdrew the material canvas from product navigation but kept its
source and isolated tests so it could be restored. That compromise left two
different products in the repository: the supported document surface and a
large canvas implementation with no entry point, layout store, inspector,
neighbour panel and probe surface. It also kept stale module maps and feature
descriptions claiming that the canvas was still a current reading.

The evidence margin has since become the only place where a document's
supporting material is read. References and document information use one
compact card shell, and future comments are expected to join the same stream.
The remaining problem is not which panel owns evidence, but how a card is
anchored to the text it explains.

Two anchor shapes are sufficient. A citation, footnote, internal link or known
drawer is attached to a phrase: it needs a point. A contiguous range such as
the file preamble is attached to a run of lines: it needs a segment. Treating
both as paragraph cards makes a drawer look like a second paragraph and makes
the preamble either disappear or take over the writing surface.

## Decision

1. The material canvas is permanently removed. Delete the `features/clusters`
   implementation, `ClusterBoardPage`, its models, layout store, inspector,
   neighbour panel, tests and probes. No canvas source remains as a dormant
   alternative implementation.
2. `/clusters/:slug` and `?view=canvas` remain compatibility addresses only.
   They redirect to the same note body while preserving the rest of the query
   and hash, so existing links do not break.
3. References and document information remain one continuous evidence stream.
   There is no reference/information tab switch. The marker colour, label ink
   and card accent distinguish reference, information and comment evidence.
4. Evidence cards use two anchor shapes:
   * a **point** for a phrase-owned citation, footnote, internal link, named
     block or known drawer; and
   * a **segment** for a range-owned item such as the document preamble.
5. A point draws a small dot at the place in the text. A known drawer or
   directive attaches to the preceding content line rather than occupying a
   source line of its own. No line crosses the gutter; the point and its card
   share a hover identity instead (`ADR-0327`).
6. A segment draws a full-width rule in the reading column. The document
   preamble is the first segment: its hidden keywords, comments and drawers are
   represented once as a fading rule with endpoint dots, an `Info` mark and a
   chevron in a compact `文档信息 · N 项 · M 行` disclosure. Activating the rule
   reveals the exact source in place; the structured key/value rows stay in the
   margin. `ADR-0327` gives every source-card pair the same hover relation.
7. The margin's structured rows are the editable authority for known metadata.
   A value edit writes the exact source line. The UI does not invent a second
   metadata store, a source badge per row or a new syntax.
8. A document's outline is published to the collapsible, resizable rail. The
   rail separates the outline from global navigation with a rule and uses the
   same caption typography for both; the evidence stream never becomes an
   outline tab again.
9. The rail is the document's contextual subject, not a global second sidebar.
   Its width is user-adjustable between 160px and 320px, with the 176px default
   restored by double-click and an accessible keyboard path.

## Consequences

* The repository has one document product instead of a supported surface plus
  an unreachable canvas. Old links still land somewhere useful.
* A drawer or directive no longer interrupts prose with an empty source line;
  it becomes a point attached to the content it describes.
* Frontmatter has an explicit, compact representation in the body and remains
  editable as structured values in the margin.
* Reference and information cards share placement behavior at a high level but
  keep different anchor geometry where the content requires it.
* The evidence stream and outline cannot be confused as two tabs of one panel.
* Deleting the canvas removes historical implementation detail that can no
  longer drift out of sync with the current UI.

## Alternatives considered

* **Keep the canvas source as a dormant implementation.** Rejected: the model,
  tests and documentation continued to claim a product surface that no user
  could reach, and every vocabulary change had to be applied twice.
* **Keep the outline in the evidence margin as a tab.** Rejected: a document's
  structure belongs in the navigation rail, while evidence belongs beside the
  prose it explains.
* **Render the preamble as an ordinary paragraph card.** Rejected: it is a
  range, not a citation attached to one phrase, and it would be pushed away
  from the first line it introduces.
* **Render every known drawer as a new paragraph.** Rejected: the user did not
  write a paragraph; the drawer is metadata about the preceding content.
* **Keep separate reference and information card components.** Rejected:
  identical shell, spacing and expansion rules would drift before comments
  arrived.

## Compliance

* `NoteSurfacePage` redirects both legacy view parameters to the note body.
* `NotePage` derives one reference-only evidence stream from `ReferenceRail`.
  Document information is not represented as evidence after `ADR-0330`.
* `InformationWidget` and `InlineDocumentSource` render the inline preamble,
  drawer and block disclosures over the same native CodeMirror document.
* `live-preview` emits `reference-point` spans for citations and links;
  document information remains at the source range it describes.
* `Layout` owns the collapsible rail and 160–320px resize boundary;
  `AppSidebar` publishes the document outline below a divider.
* Tests cover the legacy redirect, inline source ranges, point anchors, the
  reference-only evidence stream, outline separation and resizable rail.
