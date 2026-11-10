# ADR-0317: The Window Uses a Lifted Stage and a Shared Chat Plane

* **Status**: Accepted, revised by `ADR-0319`
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0266`, `ADR-0268`, `ADR-0270`, `ADR-0313`
* **Scope**: `apps/desktop/src/main.ts`, `packages/design-tokens/src/tokens.css`,
  `apps/web/src/app/styles/index.css`,
  `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/shared/components/layouts/AppChrome.tsx`,
  `apps/web/src/features/universal-chat/components/ChatPanel.tsx`,
  `scripts/theme-toggle-probe.mjs`, `scripts/shell-geometry-probe.mjs`,
  `docs/design-system.md`, `docs/research/craft-ui-study.md`

> **Revised**: `ADR-0319` removes the separate work strip and places Home and
> open-document tabs in the same 46px chrome row as the rail fold and history.
> The stage, dark palette, shared chat plane and capped content measure below
> remain in force.
>
> **Palette amendment (2026-11-07)**: dark values that carried the light
> palette's blue cast read as blue slate once darkened. The hierarchy below
> remains in force, but the dark ramp is now neutral graphite: stage `#242526`,
> work card `#2f3031`, prompt `#38393a`, with only brand and state colours
> retaining a cool cast.

## Context

The prototype's flat plane was a useful correction to a simulated dashboard, but
on macOS the single opaque rectangle made the native material disposable and the
dark appearance collapse toward black. The rail also had no desktop fold
control, and the chat drew a second hairline and surface beside the work card.

These are visual problems, not a reason to copy Craft's sidebar width, material
or window chrome. The interaction model can stay while the stage becomes more
legible and the surrounding columns share one plane.

## Decision

### 1. The stage is translucent, not simulated

`app-canvas` uses the `--app-surface` alpha layer over two quiet environmental
radials and a shallow neutral gradient. On macOS the Electron window is
transparent with native vibrancy; other hosts keep their own opaque window
material. No renderer draws a desktop wallpaper, outer window edge or fake
traffic lights.

### 2. Dark mode is graphite, not blue or black

The dark plane is `#242526` and the work card is `#2f3031`. Panels, hover states
and the prompt surface step upward from the same graphite family. Near-black is
not an acceptable default because it erases the difference between the stage,
the card and a disabled control. A blue cast that is barely visible on the light
plane is not carried into the dark ramp: colour there means brand or state, not
the temperature of the workspace.

### 3. The rail folds

The desktop rail has a control in the first group of the window chrome. The
group's right edge is the rail's right edge, including on macOS where the
native traffic-light reserve is subtracted from its width. Its width and opacity
animate in 200ms; reduced motion removes the transition. When folded, the rail
slot is zero-width, removed from the accessibility tree with `inert`, and its
page-local navigation fallback remains available.

### 4. The chat shares the plane

The dock is a 360px column of the same plane as the rail. It draws no card, no
background and no divider against the work card; space is the only separation.
Below `lg` it becomes a full-window sheet.

### 5. Content has a stopping width

`PageContentColumn` gives every working page a maximum measure. Above that
width the remaining space is divided evenly on both sides, so increasing the
window grows the margins rather than the prose without bound.

### 6. Native window controls stay native

macOS uses `hiddenInset`, a transparent vibrant window and a positioned traffic
light cluster. The renderer sends the workspace appearance preference to the
shell, which applies it to `nativeTheme.themeSource`; the shell also asserts
native button visibility when the window is created and at focus, blur, show,
restore, load, navigation and leave-full-screen boundaries. Traffic lights are
never drawn by the renderer and the chrome reserves their space so the sidebar
control does not overlap them.

## Consequences

* The stage and card remain distinguishable in both appearances.
* Native macOS material can be seen without becoming the app's background image.
* A reader can reclaim the writing width without losing page-local navigation.
* The conversation reads as another column of the window rather than a second
  application panel.
* A very wide window produces calm margins instead of an unreadable measure.
* Native traffic lights remain a host responsibility and cannot be proven by a
  browser screenshot alone.

## Alternatives considered

* **Adopt Craft's 290px translucent rail and 52px chrome.** Rejected: it changes
  the prototype's geometry and replaces OrgDown's visual language rather than
  borrowing its interaction.
* **Keep a pure opaque stage.** Rejected: it discards native material and makes
  the dark theme unnecessarily heavy.
* **Use an icon-only collapsed rail.** Rejected for this pass: the page-local
  navigation remains the compact fallback, and a second navigation grammar
  would add more chrome than it saves.
* **Draw a divider beside the chat.** Rejected: the two columns already belong to
  one plane, and the line makes the chat look like a separate card.
* **Let prose grow to the window width.** Rejected: readability is a measure, not
  a percentage of available pixels.

## Compliance

* `tokens.css` carries the translucent stage, environmental stops and graphite
  dark palette.
* `index.css` paints the stage radials/linear gradient and the reduced-motion
  guard.
* `Layout.tsx` owns the fold state, `inert` slot, card placement below the
  chrome and shared chat plane.
* `AppChrome.tsx` owns the fold control and native-safe traffic-light inset.
* `main.ts` creates a transparent vibrant macOS window with `hiddenInset`,
  `trafficLightPosition` and lifecycle reassertion of
  `setWindowButtonVisibility(true)`.
* `ChatPanel.tsx` has no desktop card or divider class.
* `scripts/theme-toggle-probe.mjs`, `scripts/shell-geometry-probe.mjs` and
  `scripts/shell-boundary-probe.mjs` measure the renderer-side consequences;
  the native traffic lights require a packaged-window visual check.
