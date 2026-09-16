# ADR-0224: A Control That Waits for a Pointer Has to Exist Without One

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the sweep this family of rounds keeps
  running: a rule written for a device the application had never been opened as)
* **Scope**: `scripts/touch-affordance-probe.mjs`, `scripts/lib/browser.mjs`,
  `docs/guides/ui-probes.md`, `docs/design-system.md` §7; `ADR-0034` (a stream
  does not wear a toolbar per row), `ADR-0123` (the shell has two shapes)

## Context

This application hides several controls until a pointer arrives: an entry's
commands, a day's fold chevron, a document tab's close button, a saved view's
remove button. The reason is written down (`ADR-0034`): on a stream, a permanent
button per row turns reading into scanning a toolbar.

A touch screen has no pointer to arrive. Every one of those controls therefore
carries `data-hover-affordance`, and one rule in the stylesheet answers for all of
them:

```css
@media (hover: none) {
  [data-hover-affordance] {
    opacity: 1;
  }
}
```

That rule had been read, never run. Nothing in the gate or in the probes had ever
opened the application as a device without a mouse, so "a finger can reach the
controls" was a claim made by a stylesheet to itself.

## Decision

### 1. The same screen is opened twice, with two kinds of pointer

`scripts/touch-affordance-probe.mjs` opens the timeline (with `--seed demo`) in
two browsers and reads the computed opacity of the first entry card's command
row:

| Shape | Before anything is touched | After the card is hovered |
| :--- | :--- | :--- |
| mouse (1280×900) | `0` | `1` |
| touch (390×844, `hasTouch` + `isMobile`) | `1` | `1` |

The touch half also asserts that the emulated device really does report
`(hover: none)` and `(pointer: coarse)` before it believes anything: a probe that
silently measured a mouse twice would pass and prove nothing.

### 2. The mouse half is the control

It is half the measurement, not a courtesy: a stylesheet that simply stopped
hiding the row would pass the touch half and fail this one — "the controls are
always visible" is a different product, and `ADR-0034`'s argument for hiding them
is intact.

### 3. The shared probe browser reports what a finger reports

`scripts/lib/browser.mjs` gained `hasTouch` and `isMobile` (both off by default),
so any probe can ask a question about `(hover: none)` or `(pointer: coarse)`
without building its own browser.

## Consequences

* A change that drops the media query (or renames the attribute the controls
  carry) fails a probe by name — 「触摸屏上卡片命令看不见（opacity 0）：手指够不到
  它们」 — instead of meeting a phone with buttons nobody can press.
* The rule and the thing that checks it sit together: §7's paragraph about
  pointer-waiting controls now names the probe, the way §7's focus-ring rule names
  `focus-ring-probe.mjs`.
* Responsive questions now have a second axis than width: this is the first probe
  in the repository that asks what the *pointer* is.

## Named, not hidden

* **One row stands for the rule.** The day chevron, the tab close button and the
  saved-view remove button hide the same way and carry the same attribute, so the
  entry card's row is what is measured; a surface that stops using the attribute
  is a different bug with a different fix.
* **Not a claim that the application is good on a phone.** That is the shell's
  two shapes and the widths `G1`/`ADR-0142`/`ADR-0178` measured; this record is
  only about controls a finger cannot reach.
* **Emulation, not a real device.** Chromium is told to report a coarse pointer;
  nobody has held this application on a phone (`E11`'s family of gaps).

## Alternatives considered

* **A jsdom test.** Rejected: jsdom has no media queries and no computed
  stylesheet — the whole question lives in a `@media` rule.
* **Read the stylesheet and check the selector exists.** Rejected: that is what
  "verified" meant before this round, and it cannot see the second half of the
  rule — that the row really is hidden for a mouse, which is what makes the
  visible-for-touch behaviour a choice rather than an accident.
* **Drive the packaged application instead.** Not needed: this is a stylesheet
  question with no shell involvement, and the development server compiles the
  same CSS. (The packaged application is where the *keyboard* questions went,
  because those involve focus and portals that a dev server does not change.)

## Compliance

* `scripts/touch-affordance-probe.mjs` — both halves green:
  `鼠标：卡片命令 opacity 0 → 悬停 1` and
  `触摸屏：hover:none=true pointer:coarse=true，卡片命令 opacity 1`.
* **Falsifiable, measured**: deleting the `@media (hover: none)` block makes the
  touch half fail with 「触摸屏上卡片命令看不见（opacity 0）」 while the mouse half
  still passes; the rule was restored and both halves are green again.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
