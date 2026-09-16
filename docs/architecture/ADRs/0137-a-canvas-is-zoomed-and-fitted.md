# ADR-0137: A Canvas Is Zoomed, and Fitted

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the last item of `ADR-0127` §5's gesture list — 缩放与小地图)
* **Scope**: `apps/web` (`features/clusters/model/cluster-view.ts` (new), `features/clusters/model/cluster-layout.ts`, `components/ClusterCanvas.tsx`, `pages/ClusterBoardPage.tsx`); `F-OE-013` (the workbench); `ADR-0127` (the canvas), `ADR-0131` (the canvas finishes its own gestures), `ADR-0132` (the board holds the references), `ADR-0002` (view state)

## Context

`ADR-0127` gave the workbench a canvas, a drag and a pan, and named 缩放与小地图 as the part it was not doing. `ADR-0131` §7 then found that the pan had never worked at all, which made the shape of the hole clearer: a canvas whose cards are laid out in columns of five is **wider than any window** as soon as a workbench holds a real pile of material, and a surface where the only way to see the rest is to drag the background is a surface you navigate by trial and error.

The user's own description of a cluster is an *infinite canvas*: 时间线的想法、参考资料、笔记，以及它们之间的关系，最后收成一个产出物. Infinite is not a size, it is a promise about how the work is looked at — and a promise that a fixed 1:1 view cannot keep.

## Decision

### 1. Two coordinate spaces, named in one place

**Canvas coordinates** are where a card sits: what the layout file holds, what the automatic layout computes. **Screen coordinates** are where it lands in the window, relative to the canvas' top-left corner. The whole relationship is one line, in `cluster-view.ts`:

```
screen = canvas * zoom + pan
```

Everything that follows is a consequence of it, and nothing else in the feature is allowed to have its own idea of where a card is.

### 2. A card is dragged in canvas pixels, the background in screen pixels

The hand measures screen pixels, so the background's pan is in them (`pan += delta`), while a card's *position* is a canvas coordinate: at 200%, a hand that travelled 120 pixels has crossed 60 canvas pixels, and the file records 60. Getting this wrong is a card that lags the pointer by exactly the zoom factor.

### 3. Zooming holds the point under the pointer still

`⌘`/`Ctrl` + wheel (which is also what a trackpad pinch sends) changes the scale, and the pan is corrected by exactly the amount that keeps the point under the pointer where it was. A pinch that scrolls the content away from the fingers is the classic way to make a canvas feel broken, and the correction is three lines.

The bare wheel is left alone: it scrolls the page, the way it does over every other surface here. The one thing the canvas does take is the *browser's* zoom gesture — `preventDefault` on that event is what keeps the whole application from zooming when somebody pinches over a workbench. (Which is also why the listener is attached by hand: React's `onWheel` is passive, and a passive listener cannot prevent anything.)

### 4. Buttons, because a gesture is not a keyboard

`−`, the percentage, `+`, and 适应. A canvas that can only be zoomed by a trackpad is a canvas a mouse cannot zoom, and these four are the keyboard's way in — the rule every control in this application follows. The percentage is a button that returns to 100%, because "get me back to where I started" is the thing people ask for after a pinch.

### 5. 适应 is arithmetic, and it is the feature the pile needed

Fit computes the box every card occupies, picks the scale that puts it on screen with a margin, centres it, and clamps to the same limits the buttons promise — a fit that magnified a two-card board to 250% would show *less* of the board than 100% does. On an unmeasured canvas (which is what a test environment reports) it does nothing rather than something wild.

### 6. The minimap appears only when it has something to say

A map of a picture that already fits is decoration. The map is drawn when the content is larger than the window at the current scale — and never before the canvas has been measured. It shows every card, the workbench's own two in the brand tone, and **the window itself as a dashed rectangle** (dashed so it is not mistaken for a card). Pointing at it moves the view there.

### 7. The scale is view state, in the file that already holds the positions

`.orgdown/clusters/<slug>.json` gains `"zoom": 1.42` beside `"nodes"`. It passes `ADR-0002`'s test by the same argument the positions do: deleting it loses an arrangement, never a sentence — the canvas re-fits and everything is readable again. It is written **debounced** (300 ms) while a card's position is written once at the end of its drag, because a pinch sends dozens of events a second and a gesture with no end must not write a hundred versions of one file.

## Consequences

* **Measured on the running application** (a real browser, the `demo` dataset, the board of 技术调研):
  * at 100%, one press of `+` gives **120%** — one step, not two, which is what a canvas that finished the tap *and* let the browser fire its own click would give (`ADR-0131` §6);
  * a trackpad-style pinch (`wheel` with `ctrlKey`, `deltaY: -160`) over a card took the scale to **165%** and the card's top-left moved from `(265, 529)` to `(263, 528)` — two pixels, which is the four-pixel offset the pointer was aimed at;
  * 适应 gave **142%**, put every one of the 7 card anchors inside the canvas box, and drew **no minimap** (there was nothing to map);
  * five presses of `+` (250%) made the minimap appear with **5 nodes and 1 dashed viewport rectangle** (84.6×59.4 map pixels), and pointing at it moved the view;
  * a reload came back at **250%** — the scale is in the file beside the positions.
* **A defect the probe found, and it would have shipped**: the minimap's arithmetic read the card's width from a `const` declared further down the component, so the first time the map had something to draw the page died with `Cannot access 'cardWidth' before initialization` — a canvas that worked until it was zoomed in far enough to need a map. The binding is now read at the top, and the comment says why.
* A workbench of thirty materials is now readable in one gesture: 适应 for the shape, zoom for the card you are reading, pan for everything between.
* **Named, not hidden**: there is no zoom **animation** (a scale that changes over time is a canvas that argues with a fast hand, and `prefers-reduced-motion` would have to be honoured anyway), no keyboard chord for zoom (`⌘+`/`⌘-` belong to the browser, and stealing them is worse than a button), no zoom-to-card, no zoom on a *selection* (there is no selection), and the minimap is a fixed 132×96 rather than resizable. A second workbench in another window does not share its scale — the file is per board, which is what "the scale this board was left at" means.

## Alternatives considered

* **Wheel to zoom, with no modifier.** Rejected: the wheel over a canvas is how a person scrolls a page, and a surface that swallows it is a surface that traps the window's scroll. The modifier is what distinguishes "zoom this" from "move on".
* **A zoom slider, or a field in the settings.** Rejected: both are further from the gesture than a pair of buttons, and neither answers "everything, now".
* **`⌘+` / `⌘-` / `⌘0` as the canvas' own chords.** Rejected: the browser and the operating system own those, and an application that takes them breaks a habit it did not teach. The buttons carry the same intent, and the command registry stays free to put a shortcut on *them* later.
* **Animating the fit.** Rejected for this slice (see "named, not hidden"): a moving canvas is harder to read than a settled one, and the steps have no animation for the same reason.
* **Storing the scale globally** (one zoom for every board, or in the browser's storage). Rejected: the layout file is already per board and beside the workspace, and a scale is a fact about *this* arrangement — a phone and a desktop want different ones, and neither wants the other's.
* **Drawing the minimap always.** Rejected: it is a second drawing of something already on screen, and the design system's rule about sections earning their space applies to canvases too.

## Compliance

* `apps/web/src/features/clusters/model/cluster-view.test.ts` — the clamp, the ratio steps, the point held under the pointer, the content box, and a fit that centres without magnifying past its limits (and answers `null` for an empty or unmeasured canvas).
* `apps/web/src/features/clusters/model/cluster-layout.test.ts` — the scale is read, written, and defaulted to 100% for a file that predates it, beside the positions.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — one press changes the scale by one step and writes it beside the workspace; a board opens at the scale its file has; 适应 does nothing on an unmeasured canvas; and a card dragged 120 screen pixels at 200% moves 60 canvas pixels.
* Measured on the running application: the numbers in Consequences, with the fitted and zoomed board screenshotted.
* `pnpm verify` — the whole gate.
