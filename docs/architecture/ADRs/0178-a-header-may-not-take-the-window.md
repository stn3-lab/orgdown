# ADR-0178: A Header May Not Take the Window

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `G1`; `ADR-0142`'s unmeasured half)
* **Scope**: `apps/web/src/pages/NotePage.tsx`, `docs/design-system.md`,
  `scripts/short-window-probe.mjs` (new); `ADR-0142` (the header rule),
  `ADR-0123` (the shell's two shapes)

## Context

`ADR-0142` measured the window's **width** and fixed three headers that squeezed
instead of wrapping. It recorded what it had not measured: *"320px 高（键盘弹起把视口
压得更扁）、超长标题允许多少行、聊天面板与对话框没有在 320px 重量"* — the height, the
length of a name, the surfaces that only appear once opened.

Measuring those found no width problems at all: seven routes × three viewports
(320×640, 320×420, 640×360) have **zero** horizontal overflow; the tasks switcher
really does scroll sideways (565px of content in 272px, every chip reachable); the
dock is a full-window sheet on a phone — reachable as 更多 → 对话 — with its
composer inside a 420px window; the export menu fits.

It also found a defect the width sweep could not see. The note page's header grows
with the note's **name** (thirteen actions plus a title the user wrote), and it is
`sticky`. Measured on a 55-character title:

| Window | Header | Result |
| :--- | ---: | :--- |
| 320×640 | 419px | the writing had 90px of window |
| 320×420 | 419px | **the editor could not be scrolled into view at all** |
| 320×300 | 419px | **nothing could be typed into the note** |

The header had become a lid over the document. `ADR-0142`'s rule ("the header
wraps; the title is never what gives way") was written about the *width* of a
squeezed title; nothing said a header may not take the window's height.

## Decision

### 1. A name longer than the header can show is clipped, not grown into

The note's title in the header is capped at about three lines
(`max-h-[5.5rem] overflow-hidden`), and the whole name travels two other ways that
are already there: the button that opens the rename field carries it as its
accessible title, and the notes list shows the same title. A header is a label
and a set of controls, not the document.

### 2. A header too tall for the window scrolls away

On a short window — a phone with the keyboard up — the note page's header is
`static` rather than `sticky` (`[@media(max-height:600px)]:static`). Nothing is
hidden: the actions are one scroll up, and the writing has the window. A sticky
element taller than half its viewport is not a header; it is an overlay.

## Consequences

* **Measured, and falsified the same way** (`scripts/short-window-probe.mjs`, a
  real browser with a real 55-character note): before these two rules the probe
  reports `clickLandsInEditor: false` and `typed: false` at both 320×420 and
  320×300 — a note that cannot be written in. After them: the caret lands, a
  character goes in, and the numbers are *320×420 → header 261px, 52px of writing
  visible at the moment the caret lands, **361px** once the header scrolls away;
  320×300 → 241px*.
* **The desk-bound build is measured too, and it is a different surface**: the
  shell's window has a floor of `minWidth: 720, minHeight: 520`
  (`apps/desktop/src/main.ts`), so the phone-sized case is the **web** surface's —
  a narrow browser window, which is what a phone runs. In the packaged
  application at its own smallest window, the same long-titled note measured a
  **181px** header and accepted typing.
* **The width sweep's findings are recorded rather than re-measured**: zero
  horizontal overflow on seven routes at three sizes; the tasks switcher scrolls
  (it is the region the design system exempts); the dock is a full-window sheet
  with a reachable composer; the export menu fits.
* **`G1`'s list is closed**: width (ADR-0142), height, long names, the dock and a
  dialog have all been measured now.
* **Named, not hidden**: on a short window the note's actions are reachable only
  by scrolling up (there is no compact overflow menu for the header's thirteen
  controls); the title is clipped rather than truncated with an ellipsis (a
  three-line clip, so the first lines stay readable); and the same height rule is
  not applied to other pages' headers — theirs are one row, measured at 97px,
  which leaves the writing room even at 300px. If a page's header ever grows
  again, this record is the rule to apply.

## Alternatives considered

* **Leave it to scrolling.** Rejected by measurement: before the rule there was
  no scroll position that put the editor in view — the sticky header covered the
  whole window at 420px and at 300px.
* **Hide the action rows on short windows.** Rejected: there is no overflow menu
  in this header's design, so hiding controls would make them unreachable rather
  than out of the way.
* **Give the sticky header an internal scroll (`max-h-[45vh] overflow-y-auto`).**
  Rejected: a scrollable region inside a sticky region on a touch screen makes a
  drag in the header scroll the header instead of the page, and the page is what
  the reader is moving.
* **Cap the header at a fraction of the viewport height and clip.** Rejected: the
  controls that got clipped would be unreachable, which is the defect, not the
  fix.
* **A compact header below `sm`** (one title line, one overflow menu with the
  thirteen actions). Rejected for now as a larger change to a header `ADR-0142`
  deliberately shaped as wrapping rows; the two rules above make the page
  writable, and this remains the better long-term shape if the action list grows
  again.

## Compliance

* `node scripts/ui-probe.mjs scripts/short-window-probe.mjs --seed demo` — the
  numbers in Consequences, on a note whose title is longer than the window; it
  fails (`滚遍了也找不到能落光标的地方`, or `点进去了，但敲不进字`) when either rule is
  removed.
* `docs/design-system.md` §A header wraps — the rule now states both halves: a
  header may not take the window, and a name longer than it can show is clipped in
  the header and whole everywhere else.
* `pnpm verify` — the whole gate.
