# ADR-0316: The Work Strip Names the Destination

* **Status**: Accepted, revised by `ADR-0319`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0298`, `ADR-0300`, `ADR-0303`
* **Scope**: `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/`, `scripts/page-alignment-probe.mjs`,
  `scripts/type-scale-probe.mjs`, `docs/design-system.md`,
  `docs/design/typography.md`

> **Revised**: the separate work strip no longer exists. The rail names a system
> destination; open documents are named in the window chrome. The rule below
> that working pages keep their title out of the paper still applies.

## Context

The working pages had a visible `h1` in their paper while the window also named
the current destination. Those two visible names competed: navigation said
where the reader was, and a page title repeated it inside the card. A note had
a different problem, because its title is part of the document rather than a
repeat of the destination.

The product still needs one accessible `h1` per route and a visible name for
every place. The question is where that visible name belongs.

## Decision

### 1. The rail is the visible destination name

For working pages, 随记 / 文稿 / 待办 in `AppSidebar` are the visible
destination. The page's `PageIdentity` remains an `h1` for the accessibility
tree and document outline, but it is `sr-only` and is not painted inside the
paper. Below `lg`, the compact bar carries the same destination names.

### 2. The document keeps its own title

An open note's tab names the note as a place, while the note title in the
document head is part of the document's content and identity. The title remains
visible in the reading column, scrolls with the document and owns the reading
head next to its metadata and controls.

### 3. There is no in-paper page title bar

Working pages begin with their actual work: a toolbar, a count, a filter, the
stream or the first row. A destination is not painted a second time as a sticky
or scrolling heading merely to satisfy document structure.

### 4. The reading rail remains

The visible content still begins on the shared page gutter. Page bodies,
toolbars and document heads use `PageContentColumn`; the hidden `h1` does not
change that geometry.

## Consequences

* A working page spends its first visible pixels on work rather than on its
  name.
* A route still exposes exactly one `h1` to assistive technology and outline
  navigation.
* A document title is not confused with a repeated destination label.
* The rail or compact bar must name every system destination; an open-document
  tab never substitutes for navigation.

## Alternatives considered

* **Keep visible page titles on every page.** Rejected: it repeats the tab and
  consumes the paper's first block without adding recognition.
* **Remove page `h1` elements entirely.** Rejected: an accessible outline and
  route identity still need one.
* **Use the tab's text as the page `h1`.** Rejected: a navigation strip is not a
  document heading, and the note route needs a separate, visible content title.

## Compliance

* `PageIdentity` renders an `sr-only` `h1` and no painted title.
* Working pages keep their `PageIdentity`; a note keeps its visible
  `DOCUMENT_IDENTITY_CLASS` title inside `DocumentSurface`.
* `scripts/page-alignment-probe.mjs` checks one `h1` per route, no `h1` in
  sticky chrome, the visible rail destination, and the document title's reading
  rail.
* `scripts/type-scale-probe.mjs` treats hidden destination `h1`s separately from
  visible document titles.
