# ADR-0339: The Rail Outline Uses One Spine

* **Status**: Accepted
* **Date**: 2026-11-09
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0069` (indent-guide visibility and the current row)
* **Scope**: `apps/web/src/features/note-outline/components/NoteOutline.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/features/note-outline/components/NoteOutline.test.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.test.tsx`,
  `docs/design-system.md`

## Context

The window rail uses a 4px tree step. That is the right density for a 160px
navigation column, but it makes the guide carry more of the hierarchy than it
did in the wider outline pane.

The rail had accumulated three competing axes: the navigation text column, the
nested list's guide, and a separate 2px bar for the current row. At the root
level the bar sat around 40px while the first guide sat around 44px. The two
lines were close enough to look related but not close enough to read as one
structure. The guide also vanished whenever the pointer left the tree, so the
4px step lost its structural support.

The heading “大纲” shared the first row's text axis and nearly its weight. It
read as the first item of the outline rather than the name of the group.

## Decision

1. Keep the window rail's 4px indentation step. Do not compensate for the small
   step by moving the guide or the text further right.
2. The spine shares the left edge of the static navigation's icon lane. One
   shared spine runs through the complete list; nested levels do not draw
   parallel guides. Hierarchy must not depend on hover alone.
3. The shared spine remains visible at very low contrast at rest and gains
   contrast while the pointer is on the tree.
4. The current row's node is centred on the shared spine. No per-level guide or
   second vertical rail is drawn beside the tree, and the current marker is a
   node rather than a caret-like bar.
5. Quiet and current rows share one neutral state grammar. Hover and current
   rows use the same faint neutral wash; the current row adds
   `text-primary`, `font-medium`, and the brand node on the spine.
6. The “大纲” label aligns with the shared spine, uses the complete disabled
   ink, medium weight, the section tracking, and a larger gap to the first row.
   It does not become a card or a pill.
7. The design system records the rail's actual 4px step rather than the older
   5px value.

## Consequences

* The eye follows one vertical structure through the outline instead of
  reconciling a separate selected bar with parallel tree guides.
* Deep outlines remain compact: four pixels per level still leave most of the
  rail for headings, and a single spine avoids a fence of near-adjacent rules.
* The spine is legible without becoming a fan of prominent lines beside the
  document.
* The current row remains quiet enough that the document, not the navigation,
  stays the visual centre.
* “大纲” reads as a group label while preserving the left alignment the product
  owner chose.

## Alternatives considered

* **Shift the nested guides a few pixels right.** Rejected: at a 4px step each
  level remains too close to the previous rule, so the lines read as a fence.
* **Use the icon lane's centre instead of its left edge.** Rejected: with no
  disclosure glyph in the static navigation, the spine and “大纲” looked inset
  relative to the persistent destinations.
* **Draw one guide per level.** Rejected: with the tight rail step, parallel
  guides compete with the words and obscure the hierarchy they are meant to
  explain.
* **Keep guides hover-only.** Rejected: a 4px step is too subtle to carry
  hierarchy alone.
* **Keep the separate active bar.** Rejected: it makes the rail look like two
  overlapping navigation systems.
* **Use brand ink and a brand fill for the current row.** Rejected: it gives
  the outline more salience than the document being read.
* **Give “大纲” a pill or card.** Rejected: the label belongs to the same flat
  navigation column, not to a separate surface.

## Compliance

* `NoteOutline.test.tsx` pins the shared-spine geometry, the nested active
  segment, and the absence of a nested rule.
* `AppSidebar.test.tsx` pins the label-to-spine alignment, the 4px step, and
  the rest/hover spine contrast.
* `docs/design-system.md` records the single spine, the 4px step, and the
  rail's state grammar.
