# ADR-0225: A Hit Target Is What the Finger Hits

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by measuring the one accessibility
  rule that only had a sentence behind it: *"Hit targets are at least 28px"*)
* **Scope**: `scripts/hit-target-probe.mjs`, `apps/web/src/app/styles/index.css`
  (`data-hit-target`), the small controls in `pages/NotesPage.tsx`,
  `pages/TasksPage.tsx`, `pages/JournalPage.tsx`,
  `widgets/journal-stream/JournalBlock.tsx`,
  `features/insights/components/TagVocabulary.tsx`,
  `shared/components/OrgText.tsx`,
  `features/calendar/components/CalendarItemLink.tsx`;
  `docs/design-system.md` §8, `docs/guides/ui-probes.md`,
  `docs/product/zh-cn/backlog.md` (`G3`)

## Context

`docs/design-system.md` §8 said, in one line: *"Hit targets are at least 28px"*.
It had no ADR behind it, no probe, and no measurement — and when it was finally
measured, **31 of the 178 controls on the six screens were under even 24px**, the
floor WCAG 2.2 AA sets for a target's size. The worst was the checkbox inside a
journal entry: 14×14, which is 13px to a finger.

Measuring it took a decision about *what to measure*. A control's painted box is
not what a finger meets: a 22px chip with an invisible ring around it is 24px to
a finger, and a 28px box with a neighbour lying over its edge is smaller than it
looks. So the probe scrolls each control into view and walks outward from its
centre in four directions, half a pixel at a time, until `elementFromPoint` stops
landing on that control (a `<label>` that labels it counts — that is what
clicking a label does). The smallest distance, doubled, is the control's size.

## Decision

### 1. The floor is 24px, and 28px stays the aspiration

24 is an outside standard (WCAG 2.2 AA "Target Size (Minimum)"), not a number
chosen to pass; a control below it fails the probe. 28 is what the design system
asks for, and the probe **prints how many controls sit between the floor and
it** — today **61** — so the gap is visible rather than quietly closed by
lowering the number.

### 2. A control may be drawn small and hit large

The controls that were under the floor keep the size the layout wants and get an
invisible ring: `data-hit-target` plus one rule in `index.css`
(`::after` with `inset: var(--hit-ring, -3px)`). The ring's width is never more
than the gap to the next control, because **a ring that grows into its neighbour
steals the neighbour's clicks — a worse bug than a small target**. Where the
space is tighter than the ring (the 14px checkboxes) the ring is given its own
width (`--hit-ring: -6px`), and it reaches into text rather than into another
control.

### 3. Where a ring cannot work, say so instead of pretending

The calendar's item bars are one text line tall (18px) and carry `truncate`,
which sets `overflow: hidden` — **measured**: a ring drawn around them is clipped
away, so it buys nothing. Growing the bars themselves is the month grid's
density, which is a design decision rather than a bug fix. They are therefore
marked `data-hit-target-pending`, the probe **reports them by name**, and it
checks that the mark is earned: a pending control has to be genuinely below the
floor, so the attribute cannot be used to silence a control that passes.

### 4. Two elements are not controls

The day ruler's graduations are a pointer-only affordance: a 7px lane in a
desktop-only column, magnified under a pointer, closer to a scrollbar than to a
button. The probe does not measure them **and** asserts the ruler is not visible
at a touch width — the exemption is earned rather than asserted. The seed
banner's 重置 belongs to the development dataset, not to the product.

## Consequences

* Before: 31 controls under 24px. After: **0** — and the number is held by a
  probe rather than by a sentence.
* The technique is one place (`data-hit-target`) rather than a padding tweak per
  component, so the next small control inherits it by carrying the attribute.
* 61 controls sit between 24 and 28. That is the real distance to the written
  aspiration, and it is registered for a decision (`G3` in the backlog) instead
  of being rounded away.

## Named, not hidden

* **Not a spacing audit.** WCAG's "spacing" exception (a small target is fine if
  a 24px circle around it does not overlap another) is not what this probe
  measures; it measures the target itself. The rings are sized so they never
  overlap, which is the same concern from the other side.
* **Not phone-shaped screens.** The probe measures the six routes at 1280×900
  (the ruler's exemption is checked at a touch width). The narrow shell is
  measured by `G1`/`ADR-0142`/`ADR-0178`.
* **Not a fixed rule for the future.** A control that cannot hold the floor
  without a decision gets `data-hit-target-pending` and a name in the probe's
  output; silence is not one of the options.

## Alternatives considered

* **Grow every small control.** Rejected: it changes the density of lists and
  chips the product chose on purpose, and it is a design decision, not a fix.
* **Ring the calendar bars anyway.** Rejected by measurement: `truncate` clips
  the ring, so the change would have looked like a fix and changed nothing.
* **Lower the rule to what passes.** Rejected: the design system states 28, the
  outside floor is 24, and "make the number match the product" is how a rule
  stops meaning anything. The gap is printed instead.

## Compliance

* `scripts/hit-target-probe.mjs` — 178 controls on `/timeline`, `/notes`,
  `/tasks`, `/calendar`, `/insights`, `/review`: **0 below 24px**, 61 in the
  24–28 band, 3 pending (the calendar bars, each verified to be below the floor),
  and the ruler confirmed invisible at a touch width.
* `data-hit-target` in `index.css`, with the reason and the neighbour rule
  written above it; the attribute is on the chips, pills, the day heading, the
  related-links counter, the backlink counter, the tag-collapse button and the
  checkboxes.
* `pnpm verify` stays the gate.
