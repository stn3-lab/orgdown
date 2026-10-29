# ADR-0276: The Composer Stands on Paper, Above the Stream

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0271` (the slot around the detached panel)
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/pages/JournalPage.test.tsx`,
  `scripts/journal-direction-probe.mjs`, `docs/design-system.md`

## Context

The composer is one node with two dresses (`ADR-0269`, `ADR-0271`):

* **inline** while the reader is at the live end — a transparent record row,
  `现在`, a dashed axis, the hollow node, the words;
* **detached** once the reader is more than 120px away — an opaque panel,
  `prompt-surface`, a hairline, the overlay shadow.

In both dresses the node sits in one sticky slot (`data-composer-slot`,
`position: sticky; bottom: 0`). The reader reported the same symptom twice —
**a record's checkbox appears inside the composer** — and it had two independent
causes, one in each dress:

1. **Between the live end and 120px** the row is still inline, and therefore
   transparent by design: it is a record of the stream. Its sticky slot was
   already holding it over the stream while painting nothing, so records
   scrolling beneath it were not hidden by anything. The slot's spacing also sat
   outside the box (`mt-2`), leaving an 8px transparent band above the composer
   even once the slot itself was painted.
2. **When detached** the panel *is* opaque, and the checkbox was still drawn on
   top of it. A record's label wraps its 24px hit target in `relative z-10`, and
   the composer slot carried `z-[4]`. Both live in the same stacking context, so
   `10` beat `4` and the label was painted after the panel: the opacity of the
   panel was never the problem, the **order** was.

The first fix addressed the transparent slot and passed its probe at the live
end; the reader still saw checkboxes over the panel, because that state was
never measured.

## Decision

### 1. The slot is the card's paper

`data-composer-slot` paints `bg-bg-content` — the card's own colour — and carries
its 8px of breathing room as `pt-2` **inside** the painted area. The sticky row
is now opaque in both dresses:

* at the live end it is invisible, because the colour matches the paper and
  nothing is under it;
* while it is stuck but inline, records pass beneath the paper instead of through
  it;
* detached, the panel's own surface sits on that paper, and the 8px above it is
  paper rather than a window.

The slot still draws no border, no shadow and no gradient. It is not a new
surface: it is the card continuing under a row that has to stay on screen. A
divider or a shadow here would say the composer is an object hovering over the
page at all times, which is exactly what the inline dress refuses.

### 2. The stream is one layer, and the slot is the layer above it

The entries container (`data-journal-stream`) becomes a stacking context
(`isolation: isolate`). Every `z-10` a record uses for a hit target, a hover
command or a small menu is then local to the stream, and the composer slot's
`z-[4]` is above the whole stream rather than competing with one element inside
it.

This is deliberately not "raise the slot above the tallest z-index found in a
record". A number chosen that way is true only for the components that exist
today: the next hover affordance with `z-20` would reproduce the bug in a
different record, and the reader would report it a third time. Isolating the
content makes the layer boundary structural — *stream*, then *composer*, then
the page's own toolbar (`z-30`) — and leaves entries free to stack against each
other as they need to.

The composer's own menus (slash commands, link completion, templates) are
children of the slot, so they stay above the entries and below the page's
toolbar.

### 3. The probes measure both states

`journal-direction-probe` now asserts the two causes separately:

* **paper** — at 60px from the live end (inside the detach threshold, so the row
  is still inline), the slot's computed background equals the card's, and
  `document.elementFromPoint` inside its top edge lands inside the slot;
* **layer** — the probe hunts for a scroll position where at least one checkbox
  actually overlaps the detached panel, then requires every overlapping checkbox
  to be unreachable at its own centre (the hit-test lands in the composer). The
  search matters: without it the assertion would pass on an empty overlap and
  prove nothing.

**Measured and reverted**, both:

* removing `bg-bg-content` fails with 「the stuck composer slot is see-through」
  at sixty pixels and 「the composer slot is not the card's paper」 at the live
  end;
* removing `isolate` fails with 「a record is painted over the detached
  composer」 while three checkbox rows pass behind the panel.

`JournalPage.test.tsx` holds the contract in jsdom, which has no paint order: the
slot carries `bg-bg-content`, `pt-2`, no `mt-2` and `z-[4]`, and the stream
carries `isolate`.

## Consequences

* The composer's visible geometry does not move: 8px above it, 8px below it, the
  same measure width. Only the paint behind those 8px, and the layer the slot
  occupies, changed.
* The stream's last record is cut cleanly at the composer's paper edge while the
  reader scrolls, with no fade. That hard edge is the same decision the detached
  panel made in `ADR-0271`: a gradient over content is a lie about what is
  opaque.
* An entry's own menus still open over its text, because they are inside the
  isolated stream; they cannot open over the composer any more. That is the
  intended reading of a sticky footer: the writing surface is the nearest layer.
* A record's `z-10` no longer has any effect outside its own entry. Anything that
  was relying on an entry's z-index to escape the stream into the page (nothing
  in the journal did) would have to be reconsidered.
* `journal-direction-probe` prints two lines: `✓ 纸面: a stuck composer paints
  the card under it…` and `✓ 图层: N checkbox rows pass behind the panel and
  none paints over it`.

## Alternatives considered

* **Raise the slot to `z-[20]` or the top of the ladder.** It fixes today's
  screenshot and leaves the next `z-10`/`z-20` inside a record free to beat it
  again; the number would have to be raised every time a hit target is added. It
  also puts the composer above things it has no business covering, depending on
  what else is at that level.
* **Lower every record's `z-10` to `1`.** A rule spread over every control that
  needs a hit target, and one new control with `z-10` restores the bug.
* **Detach at 0px instead of 120.** Every scroll would turn the row into a panel,
  so the composer would never look like part of the stream — the inline dress
  exists to say where a record lands (`ADR-0269`).
* **A gradient in the slot.** The original defect: a fade is translucent by
  construction, so whatever it fades over shows through. The paper has to be
  opaque to hide a row.
* **Make the inline row itself opaque, with a radius and a border.** Then the
  composer would be a card at the live end too, and the stream would end in a box
  rather than in a blank line waiting for a thought.
* **`margin: 0` and no breathing room.** The gap is part of the rhythm (the row
  sits 8px under the last record); moving it inside the painted area keeps the
  rhythm and closes the window.
