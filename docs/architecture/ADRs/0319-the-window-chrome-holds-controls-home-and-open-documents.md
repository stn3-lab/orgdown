# ADR-0319: The Window Chrome Holds Controls, Home and Open Documents

* **Status**: Accepted, revised by `ADR-0321`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0314`, `ADR-0316`, `ADR-0317`
* **Scope**: `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/shared/hooks/use-window-history.ts`,
  `apps/web/src/shared/hooks/use-home-destination.ts`,
  `apps/desktop/src/main.ts`,
  `scripts/shell-geometry-probe.mjs`, `scripts/shell-boundary-probe.mjs`,
  `scripts/document-tabs-probe.mjs`, `docs/design-system.md`,
  `docs/research/craft-ui-study.md`

## Context

The previous shell used a permanent 40px work strip above the card for
随记 / 文稿 / 待办 and open notes. That duplicated the rail: the same
destinations appeared once in navigation and again as tabs. The extra strip also
made the window read as two stacked toolbars when Craft's useful model is a
single window row with work inside it.

At the same time, history controls were always enabled, the sidebar fold did not
finish on the rail's right edge, and repeated history traversal could coincide
with the native macOS traffic lights disappearing. The window needed one
consistent top row rather than another local correction.

## Decision

### 1. The 46px chrome is the only row above the paper

`AppChrome` owns one 46px row from left to right:

1. sidebar fold;
2. back and forward;
3. the fixed Home tab;
4. open-document tabs;
5. workspace search and chat.

The work card begins directly below this row. There is no second tab strip and
no page title bar for a system destination. On macOS the native traffic lights
stand in the reserved leading area of the same row; the renderer never paints
window buttons.

### 2. The left controls end on the rail's right edge

The sidebar fold, history and Home form one right-aligned control group. Its
right edge is the rail's right edge (`x=188` in the prototype geometry), not an
arbitrary toolbar offset. The macOS traffic-light reserve is subtracted from the
group width so the controls land on the same edge.

### 3. History is a window capability and reflects real availability

Back is enabled only when React Router's browser-history index is above zero.
Forward is enabled only while the current entry is behind the largest index seen
in that tab. A push starts a new branch and immediately disables Forward; a pop
preserves the forward stack. The hook reads `history.state.idx` rather than
guessing from the current route.

### 4. Home returns to the most recently used first-level destination

Home remembers the most recently used first-level destination in
`sessionStorage`, including that destination's query and hash. While a document
is open, that destination is 文稿: Home's label follows the remembered function
and clicking it returns to `/notes`, rather than reopening whichever document
was last shown. Settings and other utility pages do not replace the remembered
destination. When nothing valid has been remembered, Home falls back to
`/timeline`. `ADR-0321` owns this interaction.

### 5. The Home tab is fixed; only open documents add tabs

随记, 文稿, 待办, 设置, 光阴 and future system surfaces are destinations in the
rail or compact bar. They never become tabs merely because they share the
window. One fixed Home tab always names the remembered first-level destination;
every additional tab means one open document, identified by its stable note id.

The tab row keeps pinned documents first, then the open order, and preserves
close, drag, drop and 20-document eviction behaviour. Home cannot be closed. A
document tab closes with its close control or a middle-button click.

### 6. Many tabs scroll inside the chrome

The tab row truncates each title to one line, caps a tab at `13rem`, and scrolls
horizontally inside its own region. It never produces a window-level horizontal
scrollbar. Backward and forward overflow buttons appear only when that direction
has hidden tabs. The remembered document is brought into view by adjusting the
row's own `scrollLeft`; this avoids moving an ancestor scroll container.

### 7. Native traffic-light visibility is reasserted

The macOS shell calls `setWindowButtonVisibility(true)` after creation and at
focus, blur, app-level browser-window blur, show, restore, load, navigation and
leave-full-screen boundaries. Full screen is the one state where the call is
skipped, because macOS owns that presentation. Repeated history traversal and
loss of key-window status must not leave the window in a buttonless state.

## Consequences

* The application loses one permanent 40px strip and gains one coherent window
  row.
* System navigation has one visible representation: the rail.
* Open documents remain distinguishable and recoverable without duplicating
  navigation.
* Home preserves the user's most recently used first-level view, including its
  query and hash.
* Back and Forward communicate whether they will do anything.
* A document's title change cannot orphan its tab or its history entry.
* A narrow chrome can show part of a wide active tab, but its leading edge stays
  in view and the rest is reachable through the row's own scrolling controls.
* macOS traffic-light behaviour now depends on lifecycle reassertion rather than
  a single creation-time call.

## Alternatives considered

* **Keep permanent workspace tabs.** Rejected: they repeat the rail and make a
  system page look like a document.
* **Put all destinations behind one Home button.** Rejected: Home returns to the
  most recently used first-level view; it is not a substitute for the rail's
  destinations.
* **Remember the exact previous page.** Rejected: after visiting a document,
  Home would reopen that document rather than returning to the function the
  reader was working in, and it would duplicate history controls.
* **Use browser history length for Forward.** Rejected: length says nothing
  about whether a forward entry remains after a push.
* **Keep tabs above the card.** Rejected: it creates a second header and defeats
  the single-row chrome that makes the work card the primary surface.
* **Let the window scroll when tabs overflow.** Rejected: horizontal window
  scrolling moves the rail and card, not just the tab inventory.

## Compliance

* `AppChrome.tsx` owns the single row, Home and disabled history states.
* `Layout.tsx` places the card directly below the chrome and no longer renders a
  second tab row.
* `DocumentTabs.tsx` renders only open documents and localizes overflow.
* `use-window-history.ts` and `use-home-destination.ts` implement history
  availability and first-level Home restoration.
* `apps/desktop/src/main.ts` reasserts native window-button visibility across
  lifecycle and navigation boundaries.
* `AppChrome.test.tsx` and `DocumentTabs.test.tsx` cover availability,
  navigation, Home, the fixed Home tab, middle-button close, pinning, closing
  and overflow.
* `scripts/shell-geometry-probe.mjs`, `scripts/document-tabs-probe.mjs` and
  `scripts/shell-boundary-probe.mjs` measure the rendered geometry.
