# ADR-0340: The Application Mark Is the Configurable Home

* **Status**: Accepted, amended 2026-11-10
* **Date**: 2026-11-10
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0319`, `ADR-0321`
* **Scope**: `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/shared/lib/navigation/app-home.ts`,
  `apps/web/src/pages/HomePage.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.test.tsx`,
  `apps/web/src/pages/HomePage.test.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.test.tsx`,
  `docs/design-system.md`, `docs/product/zh-cn/product-model.md`

## Context

The window chrome previously carried a fixed Home tab whose meaning came from a
remembered first-level destination. That memory could point at 随记, 文稿,
待办 or 光阴, so clicking the same Home mark could return to different places
depending on what the reader had visited earlier. The tab made the window feel
stateful in a way that was hard to predict, and it also duplicated the rail's
role as the map of system destinations.

At the same time, the rail opened with an `OrgDown / 本地 · 纯文本` identity
block. It repeated the application name and tagline without helping a reader
navigate. The logo itself still belongs at the rail's top-left, where it gives
the application one quiet mark without spending chrome width needed by tabs.

## Decision

### 1. The application mark replaces the fixed Home tab

The chrome's leading controls are ordered as follows:

1. the sidebar fold control;
2. Back;
3. Forward.

The application mark and `OrgDown` wordmark stand at the rail's top-left, above
the three destinations. The old `本地 · 纯文本` tagline is omitted. The
chrome's limited horizontal room belongs to open-document tabs rather than to
identity.

The application mark is a link to the root address. It carries an explicit
`appHome` route-state marker so the root knows that the reader asked for the
configured home rather than the generic "resume what was open" start path.

There is no fixed Home tab in the open-document strip. The strip contains only
open documents, and a system destination never becomes a tab merely because it
shares the window.

### 2. The application home follows the existing home settings

The application mark resolves the same settings that already decide the root
surface:

* `startup: 'journal'` opens `/timeline`;
* `chatPlacement: 'home'` opens the home chat;
* with neither choice, the application falls back to `/timeline`.

The explicit `appHome` request skips "resume the last document". Resuming is a
startup behaviour, not a stable home destination. A first visit still reaches
the welcome screen before any workspace surface, and an explicit query string
continues to name something and is not swallowed by the home decision.

### 3. Identity is the rail's logo and product name

The rail draws the logo and `OrgDown` wordmark as its one visible identity, with
no tagline. The brand row is a 32px Home target and remains the same link to the
configured application home. When the rail is folded, both the brand and the rail
leave the stage together; the chrome keeps only the fold and history controls.

### 4. Open documents keep the rest of the row

Open-document tabs begin on the work card's leading edge. The tab lane matches
the shell's `10px` gap after the rail, so the first tab and the card share one
vertical axis at every resizable rail width. Tabs remain scrollable when many
documents are open. Closing, pinning, middle-button close, overflow controls and
eviction continue to belong to the document strip.

## Consequences

* Clicking the application mark has one predictable meaning: go to the
  configured application home.
* The tab strip no longer contains a stateful, non-closable pseudo-document.
* The rail keeps a compact product identity and a recognizable home entry point
  without restoring the old tagline.
* The chrome gives its width to open-document tabs rather than identity.
* The first document tab aligns with the work card's left edge.
* Existing startup and chat-placement settings now have a visible, consistent
  application-level entry point.

## Alternatives considered

* **Keep the fixed Home tab and change its remembered rule.** Rejected: any
  remembered first-level destination still makes the same control answer a
  different question depending on history.
* **Use a logo-only application mark.** Rejected: the application name is useful
  orientation inside the rail, even though the chrome itself must stay free for
  document tabs.
* **Replace the rail's known destination with a Home destination.** Rejected:
  the rail is already the canonical map; Home is an application shortcut, not a
  fourth system destination.
* **Always return to the timeline.** Rejected: it ignores the user's configured
  chat home and the existing startup preference.

## Compliance

* `AppChrome.tsx` renders the fold, Back and Forward in that order without an
  application mark.
* `app-home.ts` owns the explicit route-state marker and its validation.
* `HomePage.tsx` honours the marker while preserving startup, chat placement,
  welcome and explicit-query behaviour.
* `AppSidebar.tsx` starts with the logo and `OrgDown` wordmark, without the old
  tagline.
* `DocumentTabs.tsx` exposes only open-document tabs and no fixed Home item.
* `AppChrome.test.tsx`, `HomePage.test.tsx`, `AppSidebar.test.tsx`,
  `DocumentTabs.test.tsx` and `App.test.tsx` cover the new control order, the
  configured-home brand row, the absent Home tab and card-aligned tabs.
