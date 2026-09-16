# ADR-0120: A Ring Takes the Shape of the Field

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`app/styles/index.css`; the fields carrying `data-field` in
  `pages/{NotesPage,TasksPage,JournalPage,NotePage}.tsx`,
  `widgets/journal-stream/JournalComposer.tsx`,
  `features/universal-chat/components/{ChatPanel,ChatHome}.tsx`,
  `features/ai-search/components/WorkspaceAnswerCard.tsx`,
  `features/commands/components/CommandPalette.tsx`,
  `features/quick-switcher/components/QuickSwitcher.tsx`); `docs/design-system.md` §7, §8

## Context

§7 of the design system says focus is "a 2px `brand-primary` ring at 2px offset, from
`:focus-visible`". That sentence was written for a field that is **one rounded element**, and for
most fields it is literally true: a dialog's input carries `rounded-control` on itself, and the
outline follows the radius for free.

The rest are a **bare input on a rounded surface** — the composer under the timeline, the two
rows on the notes page, the tasks page's add row, the chat's own composer, the answer card's
follow-up row. There the outline is drawn on the input, which has no radius of its own, so the
same control is a rounded card when idle and a **rectangle when focused**. Reported from the
running application with a screenshot of the notes page, and reproducible: the element that
received the ring reported `border-radius: 0px` while its surface reported `16px`.

Three fields have the other half of the same problem: they have no surface at all. The journal's
search line and a note's title being renamed are text sitting in a toolbar, and the command
palette and the quick switcher are a line above a list — the rule under them in
`border-border-subtle` belongs to the list, not to the field. Their ring had no shape to follow
either, so it was drawn as a rectangle too.

One thing made this more than a class swap: **the focus rule is unlayered CSS**. Unlayered rules
beat every `@layer`, so no Tailwind utility can take the ring away — `outline-none` on the input
has been losing to `:focus-visible` all along, which is exactly why the ring appears on the input
in the first place. The only way to say "the ring is not here" is to say where it goes instead,
in the same place the other focus rule lives.

## Decision

### 1. The ring takes the shape of the field the user sees

Where a field is one rounded element, nothing changes: the ring is drawn on it. Where it is a
bare input on a rounded surface, the ring is drawn on **the surface**, because the surface is
what the user sees and therefore what the ring has to agree with. A rounded card with a square
box inside it is the same control drawn two ways, and it reads as a drawing mistake rather than
as "you are here".

### 2. One marker, `data-field`, and one place that reads it

The element that shows the field carries `data-field`: a rounded surface, or the field itself
when it has no surface. `app/styles/index.css` draws the ring there:

```css
[data-field]:has(input:focus-visible, textarea:focus-visible),
[data-field]:focus-visible {
  outline: 2px solid var(--color-brand-primary);
  outline-offset: 2px;
}

[data-field] input:focus-visible,
[data-field] textarea:focus-visible {
  outline: none;
}
```

An attribute rather than a class per component, because the decision is about *which element is
the field*, not about how it looks: eleven fields answer it today, and the next one joins by
carrying the marker rather than by copying a class list. The rules stay unlayered next to the
existing `:focus-visible` rule, for the reason in the context: the suppression has to outrank it,
and "the ring is not here" belongs beside "the ring is here".

### 3. Only text fields are asked about

`[data-field]:has(input:focus-visible, textarea:focus-visible)` — a button **on** the same surface
(the composer's 模板 and 录音, a filter row's clear ×) keeps the ring on itself, and the surface
does not light up because a button inside it has focus. `:focus-within` would have done the
opposite, which is why it is `:has()`.

### 4. A field with no surface is given the one property the ring needs

The journal's search line, the note title, and the palette's and switcher's own fields take
`rounded-control`, so their ring is rounded too — and for the last two the `border-b` moves to a
wrapper: a rule under a list belongs to the list, and it stays straight while the ring is round.

### 5. Square controls stay square

A checkbox is a square control and its square ring is its own shape, so the sweep excludes
checkboxes (and file, range and colour inputs, which have no text box to shape).

## Consequences

* Idle and focused now agree everywhere: measured on the running application
  (`docs/guides/ui-probes.md`), the notes page's new-note row draws its ring on the
  `rounded-card` surface, and the input inside reports `outline: none`; the journal's search line
  and a renamed note's title ring themselves with `border-radius: 10px`.
* A sweep of `/`, `/notes`, `/tasks`, `/calendar`, `/review`, `/insights`, a note page, the
  settings dialog and the quick switcher found **0** text fields whose ring would be square. The
  sweep is the probe's own question — for every field, the element that would receive the ring
  must have a non-zero radius — because "the ring is the wrong shape" is a question about a
  rendered box, which jsdom does not compute.
* A new field has to remember the marker, or it quietly goes back to the old look. Two component
  tests pin the contract where the reported screens are ("the element that shows the field
  carries `data-field`"), and the sweep is the check for everything else.
* **Named, not hidden**: a screen whose field is not in the sweep's routes has not been looked at.
  Adding a route to the probe is how the next one is covered.

## Alternatives considered

* **`border-radius: inherit` on the focused element.** One line, no markers — and wrong: it would
  override the element's own radius wherever a control is nested in a rounded card (a
  `rounded-full` chip inside a card would be handed the card's 16px), and it still draws the ring
  inside the surface's padding rather than around the surface.
* **A `focus-within:` utility class on each surface.** The idiomatic Tailwind answer, and it
  cannot take the ring off the input inside: the base rule is unlayered and wins, so every field
  would show both rings, one of them square.
* **Move the focus rule into `@layer base`** so utilities can override it. It would change every
  focus treatment in the application at once — including the places that already add a
  `focus-visible:ring-*` of their own, which would start drawing two indicators — for a problem
  that is about one shape.
* **Give every bare input the surface's padding and radius** (make the input itself the card).
  Then the input's box *is* the surface, but the surface's other content (the prompt dot, the
  toolbar rows, a clear button) would fall outside the field, and the ring would no longer
  surround the controls that belong to it.
* **A `<FieldSurface>` component wrapping every field.** The right end state for a design system
  with ten more fields, and premature for eleven: a component that only renders a `div` with one
  attribute in a dozen shapes (card, control, filter row, toolbar line) is a component whose
  props would be the class list it was meant to hide.
* **Leave the palette and the switcher as they are** (a rectangle inside a rounded dialog). Their
  field is a line, but the rectangle still disagrees with the card it is drawn in, and the fix is
  one attribute and one wrapper.

## Compliance

* `docs/design-system.md` §7 (the Focus row) and §8 say the ring follows the shape of the
  control, and that a field on a rounded surface rings the surface.
* `apps/web/src/pages/NotesPage.test.tsx` and `apps/web/src/pages/JournalPage.test.tsx` — the
  surface that shows the field carries `data-field`, which is what the ring rule reads.
* Measured on the running application (`docs/guides/ui-probes.md`, the `corpus` dataset): the
  computed ring on the focused fields (radius `10px` where the field rings itself, `16px` where
  the surface does), and the sweep described in Consequences — 0 square rings across nine
  screens, including two dialogs and two open modals.
* `pnpm verify` — the whole gate.
