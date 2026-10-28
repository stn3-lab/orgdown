# ADR-0260: Interface Themes Are Orthogonal to Appearance

* **Status**: Accepted
* **Date**: 2026-10-24
* **Deciders**: OrgDown maintainers (the Da Vinci interface pass)
* **Scope**: `apps/web/src/shared/theme/interface-theme.ts`,
  `apps/web/src/shared/components/layouts/PageFrame.tsx`,
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/app/providers/workspace-provider.tsx`,
  `apps/web/index.html`, `packages/design-tokens/src/tokens.css`,
  `scripts/theme-toggle-probe.mjs`, `docs/design-system.md`,
  `docs/design/prototype/notes/design-system.md`

## Context

The Da Vinci pass replaced the application's former card-grid language with one
continuous frosted surface, a transparent rail, a rounded content card and
compact shared page toolbars. The first implementation was spread across
individual pages, which made two failures likely: a later page could copy an old
card recipe, and a future visual direction would require editing every page.

The word "theme" already had two meanings in the product. `appearance` chooses
light, dark or system; `exportLayout.theme` chooses the typography of an exported
document. Neither is the interface's visual language, and conflating them would
make a dark workspace look like a different product or make an export setting
change the application chrome.

## Decision

### 1. An interface theme is a third, independent choice

`interfaceTheme` is a workspace setting with its own registry and identifier
type. It controls material, shape, density and typographic proportions. It does
not control light/dark and does not control exports.

The three axes are:

| Axis | Stored as | Applied as |
| :--- | :--- | :--- |
| Interface theme | `interfaceTheme` | `data-ui-theme` on `<html>` |
| Appearance | `appearance` | `.dark` on `<html>` |
| Export layout | `exportLayout.theme` | Export renderer only |

### 2. The document carries both attributes independently

The application writes `data-ui-theme` and the `dark` class separately. The
pre-paint script mirrors both choices in local storage so neither axis flashes
the wrong value while the workspace file is being read. Changing one attribute
must leave the other untouched.

### 3. Components consume semantics, themes consume tokens

The TypeScript registry contains no colour values. A theme is rendered by a
theme-scoped block in `packages/design-tokens/src/tokens.css` that provides
semantic colour, material and geometry tokens for both appearances. Components
use names such as `bg-panel-surface`, `bg-quiet-surface`,
`border-border-panel`, `--app-panel-radius` and `--app-toolbar-height`; they do
not branch on a theme identifier.

### 4. One page frame owns the common skeleton

`PageFrame` supplies `PageShell`, `PageToolbar`, `PageBody`, `PageHeading` and
the shared action and panel classes. Pages choose their content and width, not
the shell's material. A new theme therefore changes every page at the token
layer rather than requiring a page-by-page restyle.

### 5. Continuity is the default; panels are discrete

Streams and lists remain continuous rows. `PAGE_PANEL_CLASS` is for an object
that can be opened, moved or acted on as a unit. `PAGE_QUIET_PANEL_CLASS` groups
metadata inside one object without introducing another border or shadow.

## Consequences

* Da Vinci is the only registered interface theme today, but the setting,
  document attribute, pre-paint cache, token selector and page frame already
  support additional themes.
* Adding a theme is a registry entry plus a semantic token block, followed by
  the same screenshot and probe checks. It is not a route-by-route rewrite.
* The settings dialog presents 「明暗」 and 「界面主题」 as separate choices.
* `theme-toggle-probe.mjs` asserts that switching appearance preserves
  `data-ui-theme`, that the theme cache survives reload, that the toolbar is
  56px, and that only `[data-main-scroll]` owns the page scroll.
* `bg-subtle`, `rounded-card` and a local shadow are retained only for older
  component internals that have not yet moved to the semantic panel classes;
  they are not the recipe for new page content.

## Alternatives considered

* **Call light/dark a theme.** Rejected: it makes the two axes unable to vary
  independently and repeats the colour half of every visual language.
* **Keep styling each page independently.** Rejected: pages already drifted in
  toolbar height, panel radius and card density, and a future theme would have
  to find every copy.
* **Put colours in the TypeScript theme registry.** Rejected: it would split the
  executable values between TypeScript and CSS and prevent appearance variants
  from being expressed by the same token contract.
* **Apply a theme by swapping page components.** Rejected: visual language is
  not product structure; a second component tree would duplicate behaviour and
  begin drifting immediately.
