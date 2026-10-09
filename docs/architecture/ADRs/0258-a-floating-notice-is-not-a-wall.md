# ADR-0258: A Floating Notice Is Not a Wall

* **Status**: Accepted
* **Date**: 2026-10-10
* **Deciders**: OrgDown maintainers (found by the short-window probe while
  walking the capture paths)
* **Scope**: `apps/web/src/app/styles/index.css`,
  `apps/web/src/features/agenda-reminders/components/ReminderNotice.tsx`,
  `apps/web/src/features/external-change/components/ExternalChangeNotice.tsx`,
  `apps/web/src/features/plugins/components/PluginRunNotice.tsx`;
  `ADR-0123` (the compact shell), `ADR-0162` (the layer ladder),
  `ADR-0165` (the reminder), `scripts/short-window-probe.mjs`

## Context

Three surfaces are `position: fixed` cards in a corner: the agenda reminder
(`ADR-0165`), "the workspace changed elsewhere", and a plugin's answer. They
grew one at a time, each with a reason to sit above the compact shell's bar, and
none of them said anything about what they do to the page underneath.

Measured on a 320×420 window (a phone with the keyboard up), with the demo
dataset's due reminder on screen:

* the card is `w-80 max-w-[calc(100vw-2rem)]` — at 320px wide it is the whole
  window, and with the title, the detail line, the action and the hint it covers
  about a third of the height;
* `document.elementFromPoint` at every point in the lower half returned the
  card, not the page;
* `page.mouse.wheel(0, 300)` over the card moved **nothing** — `main`'s
  `scrollTop` stayed 0 — because the wheel picks the element under the pointer
  and walks up its own scrollable ancestors, and the card is `fixed` with no
  scrolling of its own. On a phone-sized window the whole page was unscrollable
  in that band;
* the same wheel over the same page with the card dismissed moved `main` to 300.

Two probes had already been measuring around this: `short-window-probe` (can a
character be typed in a window too short for its header) went red, and
`hit-target-probe` read two timeline controls as 10px targets when the pointer
had actually found the notice.

## Decision

**A floating notice's own body takes no pointer, and its controls do.**

```css
[data-floating-notice] { pointer-events: none; }
[data-floating-notice] :is(a, button, input, label, summary, [role='button']) {
  pointer-events: auto;
}
```

The three notices carry `data-floating-notice`. Nothing about a card's body is
pressable today — pressing it does nothing — so nothing is lost, and what is
gained is that a wheel over it scrolls the page the reader is looking at and a
press lands where they aimed.

It is a rule in the application's stylesheet rather than three sets of utility
classes because it is one rule with one reason, in the place `[data-hit-target]`
already lives (`ADR-0225`): a small vocabulary of attributes that say *how* a
surface behaves, gathered where a reader can find them.

## Consequences

* `scripts/short-window-probe.mjs` passes again on both heights: at 320×420 the
  caret lands, a character can be typed, and the writing band is 361px once the
  header scrolls away; at 320×300 it is 241px.
* `scripts/hit-target-probe.mjs` also dismisses the reminder before measuring,
  and says why: a control *behind* a notification is a covered control rather
  than a small one. Its own count of controls changed with it (196 → 184), and
  the two timeline readings went from 10px to their real sizes.
* The notices' text is no longer selectable. That is the price of the rule, and
  it is small next to a page nobody can scroll.
* A future notice gets the rule by carrying the attribute; a surface that is
  *not* translucently a notice should not.

## Alternatives considered

* **Move the notices to a corner nothing else uses.** Rejected: every corner is
  over something, and the defect is not the position but the card claiming the
  pointer for a body that does nothing.
* **Shrink the card at phone widths.** Rejected as the *fix* — it shortens the
  wall instead of taking it down — though the card's own layout is worth a look
  on its own merits.
* **Exempt the notices inside the probes.** Rejected: the probes exist to
  measure what a reader meets, and what a reader met was an unscrollable page.
