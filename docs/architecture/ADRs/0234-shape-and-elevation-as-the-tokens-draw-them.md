# ADR-0234: Shape and Elevation, as the Tokens Draw Them

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last two claims of §5 that a browser can
  check, and the last table in the design system without a measurement)
* **Scope**: `scripts/shape-probe.mjs`, `docs/design-system.md` §5,
  `docs/guides/ui-probes.md`, `docs/product/zh-cn/backlog.md` (`G4`);
  `ADR-0059` (the reading measure), `ADR-0162` (the layer ladder, measured by
  `layer-probe.mjs`)

## Context

§5 makes two claims a browser can check:

> **Radius**: `rounded-card` (16px) for surfaces, `rounded-control` (10px) for
> inputs and buttons, `rounded-full` for pills and chips.
>
> **Elevation**: `shadow-card` lifts a card off the grouped background;
> `shadow-overlay` is for menus and dialogs only. In dark mode, elevation is a
> colour change, not a shadow.

**Radius.** The interface draws **five** values, not three. Measured over the six
screens: `3px×140 · full×101 · 10px×86 · 16px×35 · 4px×21`. The two undeclared
ones are not noise:

* **4px** is the shared inline-token class (`ORG_TOKEN_CLASSES.tag`, `.code` —
a tag or a code span inside a sentence) **and** the small text buttons like
「相关 N」 and 「转文字」;
* **3px** is the 12×12 swatch in the insights heatmap.

The first use is deliberate (an inline token is not a chip: it sits *in* a line
and a pill would push the line apart), and the second is a mark rather than a
control. But the **buttons** at 4px do contradict the sentence as written
(“10px for inputs and buttons”), and changing eight buttons' corners from 4px to
10px is a visible change on every one of them — so it is registered (`G4`) rather
than decided here.

**Elevation.** `tokens.css` says it in a comment where it defines the values:
*“Dark surfaces separate by colour, not by shadow.”* Measured, by toggling the
`dark` class the way the application does: on a light page a `.shadow-card` has a
real `box-shadow`; on a dark page it is `none`; and the **overlay** keeps its
shadow in both modes (`0 12px 40px rgba(0, 0, 0, 0.6)`). So the sentence is exact
for cards and imprecise for overlays — a dialog floats *above* the page rather
than sitting *on* it, and the shadow is what says so.

## Decision

### 1. The probe holds the closed set of radii

`scripts/shape-probe.mjs` walks the six screens and requires every radius to be
one the interface uses ({3, 4, 10, 16} or a pill), printing the distribution. A
sixth value — Tailwind's `rounded-lg` is 8px, `rounded-md` 6px — fails it by name,
which is how a stray radius would arrive.

### 2. Both modes are measured for elevation

The probe toggles `dark` on the document element and reads the same card in both
modes, plus the overlay token. Three facts are held at once: a card **has** a
shadow on a light page, a card has **none** on a dark one, and the overlay keeps
one in both. That last half is what keeps the rule honest — dropping every shadow
in dark mode would pass a simpler check and make dialogs blend into the page.

### 3. §5 describes what the tokens do

The radius sentence gains the two values the interface actually draws, with what
each is for, and the elevation sentence is split the way the tokens already split
it: cards separate by colour in dark, overlays keep a shadow because they float.

## Consequences

* Both claims are now measured, and the measurement is the authority: the
  distribution is printed on every run, so a sixth radius or a lost shadow is
  visible rather than argued about.
* The one open question (§4's four-pixel text buttons) has a name and a number
  (`G4`) instead of being settled by whoever edits the file next.
* The design system's number-bearing sections are all measured now: §4 type
  (`ADR-0233`), §5 space/shape/elevation (here and `layer-probe.mjs`), §6 icons
  (`ADR-0232`), §7 interaction and §8 accessibility (`ADR-0224`–`ADR-0228`), §9
  words (`ADR-0229`–`ADR-0231`).

## Named, not hidden

* **Not the spacing scale.** §5's base unit and gaps are their own row; a
  measurement that demanded every gap be a multiple of 4px would fail on the
  interface's deliberate 2px and 6px steps, and deciding that is a design
  question rather than a check.
* **Not a claim that all five radii are equally wanted.** The 4px button radius
  is called out as a question (`G4`); what this record holds is that no *sixth*
  one appears.
* **Not the layer ladder.** Layers 30/40/50 are measured by
  `scripts/layer-probe.mjs` (`ADR-0162`).

## Alternatives considered

* **Change the eight buttons to `rounded-control` here.** Rejected: a corner
  radius is a visible thing on every one of them, and the design system has no
  third button shape for it to land in — that is the user's call, and `G4` is
  where it waits.
* **Assert §5's three radii only.** Rejected: the probe would fail on 161
  elements whose shape is deliberate, which is how a guard stops being read.
* **Check the dark mode through the appearance setting.** Rejected: the probe
  would depend on a workspace file and a reload; toggling the class is exactly
  what the application does, and the tokens are what is under test.

## Compliance

* `scripts/shape-probe.mjs` — radii `3×140 · full×101 · 10×86 · 16×35 · 4×21`, and
  the three elevation facts, all green.
* **Falsifiable, both measured and reverted**: `rounded-lg` on one button fails
  with 「✗ / 8px 「相关 3」 …」; giving the dark card a shadow fails with
  「深色页面上卡片还在投阴影（… rgba(0, 0, 0, 0.6) 0px 1px 2px 0px）：§5 说深色里
  靠颜色分层，不靠阴影。」
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
