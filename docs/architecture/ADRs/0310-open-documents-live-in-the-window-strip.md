# ADR-0310: Open Documents Live in the Window Strip

* **Status**: Superseded by `ADR-0313` and `ADR-0314`; retained as a record of the Craft study
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: The tab placement in `ADR-0270`
* **Scope**: `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `docs/design-system.md`, `docs/research/craft-ui-study.md`

## Context

Open documents used to form a second horizontal strip on the work card's top
edge. Even after the strip became conditional, it repeated a row of navigation
inside the writing surface and made the paper begin below a ledger. Craft's
window places workspace tabs in the same row as window history and tools; the
document then begins directly inside its pane.

## Decision

1. Open-document tabs are window chrome, not page content. They render between
   the history controls and the window tools in `AppChrome`.
2. A tab is a low-contrast pill. The selected document uses the shared
   `ACTIVE_PILL_CLASS`; an unselected document stays flat until hover or focus.
3. A small document icon identifies the tab before its truncated title. Pin and
   close controls remain attached to the tab and appear only when the tab is
   active or under pointer or keyboard focus.
4. The strip keeps its existing rules: it appears only on a document route with
   at least two open documents (`ADR-0299`), and its pinned group remains first.
5. The work card contains only the scrolling page. No page-local tab ledger,
   title bar or second chrome row may be introduced.

## Consequences

* The writing surface starts at its own top edge, matching Craft's pane model.
* Window navigation and open-document navigation occupy one row instead of two.
* On narrow windows the strip scrolls sideways rather than wrapping or hiding
  the reader's active document.
* Drag-to-pin, close, middle-click and copy-address behaviour are unchanged.

## Compliance

* `AppChrome` owns `DocumentTabs`; `Layout` does not render it.
* `DocumentTabs` uses the shared selection surface and no card-edge rule.
* `DocumentTabs` tests cover the placement-independent behaviour, and
  `AppChrome` tests verify the strip is inside the window banner.
