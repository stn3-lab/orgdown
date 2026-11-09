# ADR-0321: Home Is the Last First-Level Destination

* **Status**: Superseded by `ADR-0340`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0319`
* **Scope**: `apps/web/src/shared/hooks/use-home-destination.ts`,
  `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.test.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx`,
  `docs/design-system.md`, `docs/research/craft-ui-study.md`

## Context

> This record describes the earlier remembered Home tab. `ADR-0340` replaces
> it with the application mark and the configured application home.

Home can mean several different things in a desktop workspace: a fixed launch
page, a browser-history shortcut, or a way back to the function the reader was
using. The first two either add another destination or duplicate the history
controls. OrgDown already has a rail with stable first-level destinations, so
Home should strengthen that model rather than compete with it.

The useful Craft-like behaviour is that Home follows the user's recent
first-level context. The fixed tab's label changes with that context, and
returning to it restores the function, not a stale document inside it.

## Decision

### 1. Home remembers a first-level function

The supported first-level destinations are 随记 (`/timeline`), 文稿 (`/notes`),
待办 (`/tasks`) and 回看 (`/insight`). Visiting one records its complete address,
including query and hash, in `sessionStorage` under
`orgdown.home-destination`.

Settings and utility routes do not replace that memory. If storage is
unavailable, the in-memory destination still works for the current window. If
nothing valid has been remembered, Home falls back to `/timeline`.

Future plugin-provided destinations must join the same first-level destination
registry; they cannot become a second Home model or create a permanent system
tab merely by being installed.

### 2. A document belongs to 文稿 for Home purposes

Opening `/notes/<id>` records 文稿, not the individual document. Clicking Home
then returns to `/notes` rather than reopening the last document. Because an
open document is not itself a first-level page, Home shows only its generic
house mark there rather than borrowing 文稿's icon and label. The document
remains available through its own tab, history and the notes list.

This is deliberately different from browser Back: Home answers "which function
was I using?", while Back answers "where was I immediately before?".

### 3. The Home tab is always present and follows the destination

The chrome always carries one fixed Home control on the work card's leading
edge. Its label and link follow the remembered first-level destination. It
presents that destination's icon, name and current state only while the reader
is on the first-level page itself; every deeper page, including an open
document, keeps the generic house mark and no selected state. Open-document
tabs occupy the scrollable region to Home's right.

Only open documents add tabs in the same chrome row. 随记, 文稿, 待办, 设置 and
other system surfaces do not generate document tabs. Home itself cannot be
closed.

### 4. Navigation remains observable and recoverable

Home changes the address through the router, so Back can return to the page the
reader left. The history controls remain independent and report whether their
own direction has an entry. A document tab still supports explicit close,
middle-button close and the existing overflow and eviction rules.

## Consequences

* Home is a shortcut to the reader's working function, not a fourth permanent
  navigation destination.
* Home adopts the current first-level function's icon and text; while a deeper
  page is open it collapses back to a generic house mark.
* Home never reopens a document unexpectedly; the notes list is the stable
  return point for 文稿.
* System pages remain represented once, in the rail or compact bar.
* New first-level surfaces need an explicit registry entry and tests before
  Home can remember them.

## Alternatives considered

* **Return to the exact previous page.** Rejected: it duplicates Back and makes
  Home reopen a document the user may have closed.
* **Always go to 随记.** Rejected: it ignores the user's current working
  function and turns Home into a fixed launch page.
* **Add a Home destination to the rail.** Rejected: it would duplicate the rail
  and make Home a fourth navigation item.
* **Create a tab for every system page.** Rejected: it duplicates navigation and
  makes the tab strip grow with application structure rather than work.

## Compliance

* `use-home-destination.ts` owns the destination registry, session memory,
  current-state comparison and fallback.
* `AppChrome.tsx` places Home on the work card's leading edge and passes it the
  remembered destination.
* `DocumentTabs.tsx` owns the Home control, keeps it non-closable and adds only
  open-document tabs.
* `AppChrome.test.tsx` and `DocumentTabs.test.tsx` cover changing labels,
  document-to-文稿 behaviour, fallback, disabled history and middle-button
  close.
* `docs/design-system.md` and `docs/research/craft-ui-study.md` describe Home as
  the last first-level destination.
