# ADR-0342: System Destinations and Page Archetypes Own Navigation and Layout

* **Status**: Accepted
* **Date**: 2026-11-10
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/lib/navigation/system-destinations.ts`,
  `apps/web/src/app/AppRouter.tsx`,
  `apps/web/src/shared/components/layouts/SystemPageFrame.tsx`,
  `apps/web/src/shared/components/layouts/PageContextNav.tsx`,
  `apps/web/src/shared/components/ui/PageActionButton.tsx`,
  `apps/web/src/shared/components/ui/PageField.tsx`,
  `apps/web/src/shared/components/ui/SegmentedControl.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/shared/components/layouts/CompactBar.tsx`,
  `docs/design-system.md`

## Context

System navigation had been assembled independently in the rail, compact bar,
router and pages. Labels, icons, paths, route material and selected treatments
could therefore drift. 随记, 文稿 and 待办 also used different parent-selection
rules: 文稿 and 待办 were softened whenever a contextual child was current,
while 随记 kept the normal selected treatment.

Page layout had the same problem one level down. A page could choose its own
surface, toolbar material, maximum width, action styling and field material.
Those choices looked harmless locally, but they made neighbouring system pages
describe different window structures even when they belonged to the same
product hierarchy. Contextual maps could also appear in both the rail and the
page at desktop widths.

## Decision

### 1. One registry owns system destinations

`system-destinations.ts` is the single source for every system destination's
identity, canonical path, label, icon, navigation kind, toolbar surface,
descendant surface, contextual-map kind and shortcut.

The router derives its route paths from the registry. The rail, compact bar and
command registry consume the same entries. A system destination is not an open
document and never becomes a document tab.

Segment-aware resolution decides which destination owns an address. `/notes`
uses the stage; `/notes/:slug` uses the work card. `/notes-archive` is not
allowed to masquerade as `/notes`.

### 2. Primary selection describes ownership, not route depth

Every primary destination uses the same raised selected pill whenever its
subtree owns the current address. A contextual child may then identify the
current location inside that destination. The parent and child belong to
different maps, so this is not two answers to the same question.

The parent remains `aria-current="page"` because it names the system page.
Contextual rows use `aria-current="location"` because they identify the current
place inside that page. This is the same semantic already used by the document
outline.

### 3. Page archetypes own material and measurement

System pages use `SystemPageFrame`, `SystemPageToolbar` and `SystemPageBody`.
They choose a product archetype rather than raw width and surface classes:

* `stream` is 随记's reading-and-margin measure;
* `collection` is a wide collection drawn directly on the window stage;
* `tasks` is a focused list or a wide board;
* `overview` is a single reading-measure page on the work card;
* `settings` is a full-width utility page on the work card.

An archetype may expose named modes such as `compact` or `wide`. A page cannot
invent a new maximum width, toolbar material or second page background by
passing a class.

`PageWithMargin` still composes a reading column and a contextual margin, but
the archetype owns the complete width. Drawing or hiding the margin changes the
right edge, not the reading column's measure.

### 4. One owner renders a contextual map at each breakpoint

Above `lg`, the rail owns task lists, document shortcuts or the open document's
outline, and settings sections. Below `lg`, where the rail is a drawer,
`PageContextNav` provides the same choices in the page.

Page-owned maps are always hidden at `lg` and above. This rule is encoded in the
component rather than repeated as a local responsive decision, so the same
navigation cannot appear twice in one window.

### 5. Reused product controls own interaction state

`SegmentedControl` owns mutually exclusive view choices, `PageActionButton` owns
toolbar action and selected states, and `PageField` owns the quiet field frame
used by search and creation inputs. Callers may provide layout, never a second
hover, selected or focus surface.

In particular, an input's editing state is its caret. It does not acquire an
outer highlight ring or a coloured focus background.

## Consequences

* Renaming a destination or changing its path now has one edit point.
* 随记, 文稿 and 待办 no longer teach different rules for the same hierarchy.
* Desktop tasks and settings no longer render a second copy of the rail's
  contextual map.
* Page width and toolbar material are decisions of a named archetype, not a
  local class.
* Search, new-note, task-entry and segmented controls share resting-state
  recipes and accessibility semantics.
* The registry and archetypes are small extension points for future system
  destinations without making future plugin destinations look like documents.

## Alternatives considered

* **Keep labels and paths local to each navigation surface.** Rejected: it
  keeps the drift possible and makes one destination answer differently in the
  palette, rail and compact bar.
* **Use only a quiet parent fill when a child is current.** Rejected: it makes
  文稿 and 待办 look unlike 随记 and obscures which system destination owns the
  address. The hierarchical distinction belongs between parent and child, not
  between destinations.
* **Let pages pass a width and surface directly.** Rejected: a type-enforced
  archetype is what keeps neighbouring pages on one shell contract.
* **Keep page-local responsive navigation visible at every width.** Rejected:
  it duplicates navigation and makes two competing selected items.
* **Use a global focus style for every field.** Rejected: fields are not all the
  same object, and a persistent outer ring makes a bounded input look active
  after the caret has already communicated editing.

## Compliance

* `system-destinations.ts` owns identities, paths, labels, icons, surfaces,
  contexts and shortcuts.
* `AppRouter.tsx` resolves route material and route paths through the registry.
* `AppSidebar.tsx` and `CompactBar.tsx` render primary navigation from the
  registry and use shared selected recipes.
* `SystemPageFrame.tsx` owns system-page archetypes, toolbar material and body
  width.
* `PageContextNav.tsx` owns the narrow-window contextual map and hides it where
  the rail owns the same map.
* `SegmentedControl.tsx`, `PageActionButton.tsx` and `PageField.tsx` own their
  interaction states.
* `system-destinations.test.ts`, `SystemPageFrame.test.tsx`,
  `PageContextNav.test.tsx`, `PageField.test.tsx`,
  `PageActionButton.test.tsx`, `AppSidebar.test.tsx`, `TasksPage.test.tsx` and
  `SettingsPage.test.tsx` cover the registry, archetype, ownership and state
  contracts.
