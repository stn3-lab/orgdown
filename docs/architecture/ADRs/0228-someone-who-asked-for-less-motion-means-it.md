# ADR-0228: Someone Who Asked for Less Motion Means It

* **Status**: Accepted, amended 2026-11-10
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the interaction table's motion row, the
  last of §7's promises that a browser can be asked about)
* **Scope**: `scripts/reduced-motion-probe.mjs`, `docs/guides/ui-probes.md`,
  `docs/design-system.md` §7

## Context

§7's interaction table states the motion rule in one row:

> **Motion** — Colour and opacity only, under 300ms, and honour
> `prefers-reduced-motion`. Nothing moves on its own; every animation is the
> user's doing.

Three of those four clauses are checkable, and the middle one is the one that
gets quietly broken: `prefers-reduced-motion` is a setting most people never
touch, so an application that ignores it looks perfect to everybody measuring by
eye. This is the same shape as `ADR-0224`'s pointer rule — a media query that has
to reach elements — and the same kind of reader is at the other end: somebody who
gets motion sick, who asked their system for less and would get the interface's
own animation anyway.

## Decision

### 1. The same screen is opened twice, with two preferences

`scripts/reduced-motion-probe.mjs` opens `/notes` twice and reads a chip's
computed `transition-duration` and `animation-duration`:

| Shape | Transition | Animation |
| :--- | :--- | :--- |
| the system says nothing | `0.12s` (the `duration-fast` token, inside the 300ms §7 promises) | `0s` |
| the system asks to reduce | `1e-05s` = `0.01ms` | `1e-05s` |

The probe also asserts that the emulation took: it reads
`matchMedia('(prefers-reduced-motion: reduce)')` on both halves, so a probe that
silently measured the same preference twice fails instead of passing.

### 2. The half without the preference is the control

A stylesheet that simply stopped animating would pass the reduced half and fail
that one. "Nothing animates" is a different product from "it animates unless you
asked it not to", and the entry is the measurement that keeps the rule a choice.

### 3. Motion that is the user's doing

The `animation-duration` of a control that is not animating is `0s` — the probe
reads it on both halves, so a future change that gives a chip a looping animation
is visible in the same output. It does not audit the whole interface for
self-starting motion (a screenshot cannot), and that is named below rather than
implied to be covered.

### 4. The normal duration is a semantic token

The 2026-11-10 amendment aliases the interface's ordinary transition to
`--app-motion-fast` (`120ms`). State settling uses
`--app-motion-standard` (`170ms`), layout movement uses
`--app-motion-layout` (`200ms`), and all three share
`--app-ease-standard`. `ADR-0341` makes those same tokens part of the measured
interaction-state contract, so a local duration cannot drift away from the
reduced-motion rule unnoticed.

## Consequences

* A reader who asked for less motion gets less motion, and the rule that says so
  is held by a probe rather than by a sentence in a stylesheet.
* A transition that grows past 300ms fails the same probe's first half, so §7's
  own ceiling is measured too.
* The two media-query rules this interface depends on (`ADR-0224`'s pointer and
  this one) now have the same shape of proof: two shapes of the same screen, one
  of them the control.

## Named, not hidden

* **Not a search for self-starting motion.** "Nothing moves on its own" is a
  claim about every component; the probe reads one control's animation duration.
  A looping animation elsewhere would need its own row.
* **Not a preference the application stores.** This is the *system's* setting, as
  the CSS media query reads it; the workspace's own appearance settings are a
  different thing (`§11`).
* **Not a frame-rate claim.** The 300ms ceiling is measured as a declared
  duration, not as smoothness.

## Alternatives considered

* **Trust the stylesheet.** Rejected: `@media` blocks are exactly what a later
  refactor drops without noticing, and nothing else in the gate reads CSS.
* **Only the reduced half.** Rejected: without the control, a build that had
  lost its transitions entirely would look like a pass.
* **A jsdom test.** Rejected for the same reason as `ADR-0224`: jsdom has no
  media queries.

## Compliance

* `scripts/reduced-motion-probe.mjs` — both halves green:
  `未要求减少动效：过渡 0.12s，动画 0s（≤300ms）` and
  `要求减少动效：过渡 1e-05s，动画 1e-05s（都被压到 0.01ms）`.
* **Falsifiable, measured**: deleting the `@media (prefers-reduced-motion:
  reduce)` block makes the reduced half fail with
  「要求减少动效之后，标签还在动：过渡 0.12s，动画 0s。」 while the first half still
  passes; the rule was restored and both halves are green again.
* `ADR-0341` extends the same motion tokens to every probed interaction role.
* `pnpm verify` stays the gate; both probes are listed in
  `docs/guides/ui-probes.md`.
