# ADR-0268: The Window Has a Chrome, and Its Plane Is One Solid Colour

* **Status**: Accepted, revised by `ADR-0317`
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (second pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0266` (the stage's gradient was described as the shell's
  plane, and window-level actions lived in the rail and page toolbars)
* **Scope**: `packages/design-tokens/src/tokens.css`,
  `apps/web/src/app/styles/index.css`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/widgets/appearance-toggle/AppearanceToggle.tsx`,
  `apps/web/src/features/commands/`, `scripts/*-probe.mjs`,
  `docs/design-system.md`

## Context

The Mist prototype paints the **stage** — the area outside the window — with a
soft gradient, and the **window's own plane** with one flat colour
(`--shell-tint`). The application took the gradient and used it as the window
plane: the rail and the work card floated on a gradient, and a grain layer sat
over it. Read beside the prototype, the real window looked like a screenshot
pasted onto the stage.

The window also had no title bar. The three actions that belong to the window
rather than to any page — capture, the chat, appearance — were scattered: two
rows at the foot of the rail, and a compose button in a page toolbar. The
prototype puts them in a 46px chrome row that spans the rail and the card, so
the window has one edge and the page keeps its own head inside the card.

## Decision

### 1. The plane is one solid colour

`--app-surface` and `--app-bg-base` are flat (`#eef2f8` light, `#0b0e13` dark).
The gradient belongs to the stage, which the host draws; the application draws
no second window and no grain. `--app-material` keeps the frosted material for
drawers and overlays that genuinely float above the plane — it no longer
borrows `--app-surface`, because a material is not a plane.

The dark plane and the dark card differ by one step; the card's hairline is what
separates them, which is also how the prototype reads.

### 2. The window owns a 46px chrome row

`AppChrome` renders `header[data-app-chrome][data-window-drag]` above the shell
row, holds the right-hand cluster, and leaves the left side empty as the drag
handle. The shell row below is
`[rail | work card | chat]`, with 10px between the rail and the card and 12px
between the card and the window edge.

The chrome carries only window-level actions:

| Action | Shape | Why it is here |
| :--- | :--- | :--- |
| 命令面板 | icon button, `aria-label="命令面板"` | available on every page, and not a page's own search |
| 记 | text button | capture is about the window, not the journal |
| 对话 | icon button, `aria-pressed` | the chat is a dock (`F-IA-009`) |
| 外观 | icon variant of `AppearanceToggle` | visible from every page |

A page's own toolbar stays inside the work card, unchanged (`PageToolbar`,
`data-app-topbar`). The command palette is opened through the command host's
`openPalette()` rather than a hard-coded command id, so the chrome does not know
what the palette is called internally.

The rail loses its drag strip and its window-level rows; it keeps the brand,
the three destinations, the week card, the clock, settings and the session
notice.

### 3. The host's window controls are reserved, not imitated

On macOS the desktop shell draws native traffic lights over the chrome. The
stylesheet reserves their width only in that host
(`html[data-host='electron'][data-platform='darwin'] [data-app-chrome]`), and no
fake window buttons are drawn anywhere.

## Consequences

* The stage gradient is no longer part of the product's own surface; a probe
  that asked the canvas for a gradient now asks it for a solid colour.
* Window-level actions are reachable from every page with one rule, and a page
  toolbar can no longer claim to be the only door to capture or chat.
* The rail is purely a map. Anything that belongs to the window must be added
  to the chrome, not to the rail's foot.
* The chrome is the drag region; a control added to it must be marked
  `no-drag`, which the stylesheet already does for buttons.
