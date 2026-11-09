# ADR-0313: The Rail Changes Its Subject, Not Its Frame

* **Status**: Accepted, revised by `ADR-0314`, `ADR-0315`, `ADR-0317` and `ADR-0340`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: The Craft visual adoption in `ADR-0309`, `ADR-0310` and
  `ADR-0312`
* **Revises**: The fixed-destination rule in `ADR-0266` and `ADR-0278`
* **Scope**: `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/features/open-documents/components/DocumentTabs.tsx`,
  `apps/web/src/features/task-views/store/my-day-context.ts`,
  `apps/web/src/pages/TasksPage.tsx`, `apps/web/src/pages/SettingsPage.tsx`,
  `apps/web/src/app/styles/index.css`, `packages/design-tokens/src/tokens.css`,
  `docs/design-system.md`, `docs/research/craft-ui-study.md`

## Context

Craft keeps one window frame and changes the subject of its left column with
the place that is open. Workspace navigation, document navigation and settings
can use the same pane, row height and selection grammar without replacing the
window.

During the Craft comparison, OrgDown also copied visual decisions that do not
belong to the product: a wide translucent rail, a tinted canvas wash, a
compact sans document identity, tabs in window chrome and a full-height window
inspector. Those changes made the application less like the approved Mist
prototype in `docs/design/prototype/`.

The interaction is useful. The visual translation is not. OrgDown therefore
keeps Craft's navigation behaviour while restoring the prototype's frame.

## Decision

> `ADR-0340` later moved the application identity out of the rail and into the
> window chrome. The rail begins directly with its destinations; the identity
> line below belongs to this record's earlier frame.

### 1. The prototype defines the visual frame

The shell follows `docs/design/prototype/styles.css`:

* a flat `--app-surface` plane with no Craft wash or measurable glass;
* a 46px window chrome row, owned by the host rather than simulated by the
  renderer;
* a 176px transparent rail with no divider or material;
* the `OrgDown / 本地 · 纯文本` identity (later moved to the chrome by
  `ADR-0340`), three destinations, a 回看 card and settings at the rail's foot;
* one white work card with an 18px radius and the card's single ambient shadow;
* open-document tabs on the card's top edge, outside its scrollport;
* document material inside the card's second column, not in a window inspector;
* the content serif for document titles and prose, with page titles at 30px on
  a phone and 26px from `sm` upward.

The renderer does not draw the outer desktop, window edge, traffic lights or a
second window shadow. The host owns those.

### 2. The active function extends the rail

The three destinations remain the stable primary map. One contextual map may
appear beneath them:

* `/tasks` lists the five smart task views in `TASK_VIEWS` order, with their
  live counts;
* `/notes` lists all documents and the workspace's pinned documents;
* `/settings` lists the canonical settings sections.

The contextual map uses the rail's existing 32px rows, 14px marks, 13px words
and controlled surfaces. A section label names the subject. The map is not a
card and does not introduce a Craft material.

### 3. The child owns the selected pill

When the active location is inside a contextual map, the parent destination
uses only a quiet fill and stronger ink. The contextual child carries the one
white selected pill. This keeps a single selected object on the rail and makes
the hierarchy visible without adding another surface.

### 4. The address remains the source of truth

Task and settings selections are read from `list` and `section` in the URL.
Opening a contextual row behaves like every other destination: back, forward,
reload and copied links all land in the same place. The rail does not keep a
parallel selection state.

### 5. The page map is the compact fallback

The task list switcher and settings margin remain in the page as fallback
navigation. At the desktop rail breakpoint the stylesheet hides
`data-page-context-nav`, so the same choices never compete in two columns.

### 6. The change of subject is small motion

The contextual section enters with a 180ms opacity and 4px vertical shift. It
does not slide or replace the rail, and it does not animate the work card.
`prefers-reduced-motion` removes the animation.

## Consequences

* Task and settings functions are operable from the window frame.
* The rail gains Craft's two-level navigation grammar without adopting Craft's
  sidebar material, width, type or window composition.
* The prototype's single-card frame is restored across the shell, document
  surface and open-document tabs.
* `ADR-0309`, `ADR-0310` and `ADR-0312` remain useful as records of the Craft
  study, but their visual adoption decisions are superseded.
* A task list is one link from any page where the rail is present.
* Folding the rail leaves complete page-local navigation.
* `myDay` exposes a key-only read so the rail never owns a second copy of
  today's list outside the provider.

## Alternatives considered

* **Copy Craft's window composition as well as its navigation.** Rejected:
  that contradicts the approved prototype and changes the shell's material,
  type and reading layout.
* **Keep every task list and settings section only on the page.** Rejected:
  the rail then remains a first-level menu while the current function's map
  sits beside it.
* **Move the page controls into the rail and remove every fallback.**
  Rejected: below `lg`, folding the rail would remove the only way to change
  task list or settings section.
* **Draw the context as another card inside the rail.** Rejected: the rail is
  one flat navigation column, not a dashboard.
* **Store the active task or settings section in React state.** Rejected: the
  URL already owns these places and must remain linkable.

## Compliance

* `AppSidebar.test.tsx` checks the transparent 176px rail, identity, 回看 card,
  contextual maps, URL selections and the parent/child selection hierarchy.
* `App.test.tsx`, `AppChrome.test.tsx`, `DocumentTabs.test.tsx` and
  `CompactBar.test.tsx` check the restored prototype shell.
* `TasksPage` and `SettingsPage` mark their local maps with
  `data-page-context-nav`; the stylesheet hides them while the desktop rail
  supplies the same map.
* The rail's rows reuse `ACTIVE_PILL_CLASS` and `QUIET_CHOICE_CLASS`; no Craft
  material, width or colour token is introduced.
* Visual acceptance uses the prototype screenshots at 1440x900, 1180x820,
  1024x768 and 390x844 in both appearances.
