# ADR-0282: The Phone Bar Carries Three Places and One Capture

* **Status**: Accepted
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0123` (the compact shell's navigation — the drawer, the
  fixed bar and the safe-area padding are unchanged; this record changes what
  the bar itself offers and how)
* **Scope**: `apps/web/src/shared/components/layouts/CompactBar.tsx`,
  `apps/web/src/shared/components/layouts/CompactBar.test.tsx`

## Context

The compact bar below `lg` held four destinations and 更多: 随记, 文稿, 待办 and
回看, with the drawer behind the last. It worked, and it read as a rail lying on
its side — which is what `ADR-0123` feared and could not avoid while every place
the rail offered had to be reachable from the bar.

Two things changed the arithmetic:

* 回看 became **one destination with three readings** (`ADR-0281`), whose card
  in the rail is the way in on a phone;
* capture became the one thing a phone does that the bar did not offer at all —
  the record composer was reachable only by going to the timeline first.

The prototype's bar is four columns: 随记, 文稿, a raised ＋ in the ink colour,
and 待办.

## Decision

### 1. Three places, one capture, one drawer in five columns

The bar is five equal columns: **随记, 文稿, ＋, 待办, 更多**.

The three destinations are the prototype's, in its order. The ＋ sits between
the second and the third, which is the exact middle of five — the raised thing
in the centre of the bar rather than a fourth place on it.

更多 keeps the drawer, and the drawer keeps the rail: 回看's card, the chat and
the settings are one tap away there. A bar with four destinations and no drawer
would have made 回看 and 设置 unreachable on a phone; dropping 回看 from the bar
without a drawer would have been worse.

### 2. The capture is a link to the composer, not a sheet

The ＋ goes to `/timeline?compose=1`, the one-shot request the timeline already
understands: it focuses the inline composer and removes the parameter from the
address. The composer is the record surface (`ADR-0269`, `ADR-0276`); a capture
sheet on a phone would be a second way to write a record, with its own state and
its own keys.

It is a `<Link>`, not a tab: it does not light up, because it is an act rather
than a place.

### 3. The mark is 44×44, ink on paper, in the middle

`size-11` (44px, the touch floor), `rounded-[12px]` — a radius from the closed
set, not the prototype's 9px, which is not in it — the primary ink fill with the
card's own colour for the glyph, and the card shadow (`0 8px 20px` at 24%) so it
stands above the bar's material. `active:scale-95` is the whole press feedback;
the bar has no other motion.

The item labels stay `text-label` and the icons 18px, and the bar keeps its fixed
position, its frosted material and its `env(safe-area-inset-bottom)` padding.

## Consequences

* A phone offers the three places it is used for, one action that is the reason
  the application exists, and a drawer for everything else — the same shape the
  prototype arrived at.
* 回看 is one tap further away on a phone (drawer, then its card). That is the
  cost of not being a fourth tab, and it is the right cost: a review is read
  deliberately, a record is written in a hurry.
* The bar's accessible names are its visible words; the ＋ carries `记一条` as
  its label, so a screen reader announces it as an action rather than as "plus".
* A future destination added to the bar has to displace one of these five; there
  is no sixth column.

## Alternatives considered

* **Keeping 回看 as a fourth tab and putting ＋ above the bar.** A floating
  button over the content covers the last line of every page and has to be
  dismissed; the bar's own middle is already the right place.
* **A six-column bar.** Six labels in 390px are five characters wide each; the
  drawer already holds what the fifth column would have been.
* **Opening the capture dialog (`QuickCaptureDialog`) instead of the composer.**
  The dialog is the desktop's capture from anywhere; on a phone the timeline's
  composer is the same act on the surface that shows what was just written.
* **Replacing 更多 with a 回看 tab and reaching the settings from the rail's
  card only.** The rail is not drawn below `lg` at all; without a drawer there
  is nothing to open it.

## Compliance

* `CompactBar.test.tsx` asserts the three destinations' hrefs, the capture link's
  target (`/timeline?compose=1`), that 回看 is not a tab, and that 更多 carries
  `aria-expanded` for the drawer.
* `hit-target-probe` measures the bar's controls at 390×844; `touch-affordance`
  covers the raised capture.
