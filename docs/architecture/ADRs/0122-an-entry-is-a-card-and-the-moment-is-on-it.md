# ADR-0122: An Entry Is a Card, and the Moment Is on It

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (product call: follow Apple's Journal)
* **Scope**: `apps/web` (`widgets/journal-stream/JournalBlock.tsx`,
  `pages/JournalPage.tsx`, `shared/lib/date/format-captured-at.ts`); `F-CI-001`;
  **supersedes `ADR-0034` §1** (an entry is a turn, not a card); keeps `ADR-0034` §2 (the
  ruler), `ADR-0035` (folding a day), `docs/design-system.md` §5 and §"Stream"

## Context

`ADR-0034` drew the timeline as a transcript: a muted line of small print above each entry,
the text on the page background, commands on hover, **no border, no shadow, no card**. Its
reason is worth keeping in view, because this record reverses the shape and not the reason:
a day of ten captures had become ten boxes, and "the eye bounced between their borders
instead of down the text".

What has changed is the product call. The reference for this surface is now **Apple's
Journal**, and its own journal page (macOS, 2026) draws the opposite: every entry is a
rounded panel on the page — Apple's is a dark fill a shade above the page, 16px radius,
roughly 16/12 padding, with the entry's text at the top and, at the **bottom left**, the
moment printed in full: `Sun, Jun 22, 2025 at 20:59`. The bottom right carries a `⋯`. Day
headings are not used at all: months are the headings, so a card has to say its own date.

Three of our own facts made the change cheap and honest rather than a restyle for its own
sake:

* The card material already exists and is written down (`docs/design-system.md` §5):
  `rounded-card` (16px), `bg-bg-subtle`, `shadow-card`, card padding 16/12, **12px between
  cards**. The notes list has been drawing exactly that since it was built.
* The moment was already a formatter (`formatEntryStamp`), and it was already carrying the
  day — just printed above the text, in a stamp that the group heading also said.
* `ADR-0034` §2's ruler and `ADR-0035`'s folding are untouched by this: neither is about how
  one entry is drawn.

## Decision

### 1. An entry is a card again

The block is `rounded-card bg-bg-subtle px-4 py-3 shadow-card`, with
`hover:shadow-overlay` — the notes list's own card recipe, because there is one card material
in this application and a second one would be a second vocabulary for the same thing. Cards
are laid out at `gap-3` (12px), which is the distance §5 already prescribes between cards.

The difference from the notes list is what is *inside*: the reading surface, the tags, the
composer's editor when it is open, the moment, and the hover commands — an entry, not a
document.

### 2. The moment moves to the card's foot, in full

`formatEntryStamp` now writes the whole moment — `2026年9月14日 周一 09:12` — and it is
printed at the **bottom left** of the card, at `text-label` in `text-disabled`. Three
reasons, in order of weight:

1. it is what the reference does, and the user asked for the reference;
2. a card is read on its own: the group heading above it scrolls away, which is why Apple's
   cards carry the year and the weekday even under a month heading;
3. the card's foot is where metadata belongs once the entry has a body — the same corner
   holds `捕捉自 …` and `被引用 n`.

The weekday is kept for the reason the day heading keeps it: "which day was that" is the
question a stream of days is read with.

### 3. The commands stay on hover, opposite the moment

Apple puts a permanent `⋯` in the bottom right of every card. We keep `ADR-0034`'s rule
instead — **commands appear on hover or focus** — and only borrow the *position*: the row
sits opposite the moment, inside the card. A permanent button on every card is what turns a
stream into a toolbar, and that argument was not about borders.

### 4. The text is not clipped

Apple fades a long entry and cuts it. Ours shows the entry whole: on this timeline the entry
*is* the content, and the reason to open the app is reading what was written. A clamp would
be a second decision with its own "expand" affordance.

## Consequences

* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the
  card is `border-radius: 16px`, `background: rgb(28, 28, 30)` (`bg-subtle` in the dark
  theme, which is the same value Apple's cards use), `padding: 12px 16px`; the entry text
  starts at the card's top-left inset and the moment's box sits **below the text**, at the
  card's left padding edge (text 345–527, moment 545–563, card 333–575); clicking into a card
  keeps both (card left 442, text left 458, before and during editing).
* The day heading now repeats inside each card's stamp when the workspace groups by day
  (`2026年9月14日 周一` above, `2026年9月14日 周一 09:12` on the card). That is Apple's own
  pattern one level up — its month heading repeats in every card's date — and it is the price
  of a card being readable after its heading has scrolled away. If it reads badly in use, the
  alternative is one conditional: **the stamp says the time only under a day heading, and the
  whole moment under a month heading** (i.e. it says what the heading does not).
* `ADR-0034` §1 is superseded; its **reason** is recorded here rather than discarded, because
  the risk it named is real: ten cards in one day is ten boxes. What keeps it readable is that
  each entry is *one surface* with a fill and no border, 12px apart — not a stack of outlines
  with footers.
* Nothing else about the stream changes: the ruler (`ADR-0034` §2), folding a day
  (`ADR-0035`), search results, the relevance order, selection, and the promotion menu all
  keep working, because they are all built on the same block.

## Alternatives considered

* **Keep the transcript shape.** Rejected by the product call, and the reference points the
  other way. Recorded here as still-open, not as wrong: if ten cards in a day turn out to read
  worse than ten turns, this record is the one to revisit, and the change is one class list.
* **Cards without a fill** (a hairline border instead, or a hover fill only). Rejected: Apple's
  card is a *fill* on a black page, and `bg-subtle` is already this application's word for
  "raised off the grouped background" (§5). A border would be a third material.
* **Time only, no date** (the old stamp, moved down). Rejected for now: it is a card saying
  less than the card above the heading did, and the reference says the whole moment. Kept as
  the named alternative in Consequences.
* **A permanent `⋯` per card.** Rejected: see decision 3.
* **Clamp long entries with a fade.** Rejected: see decision 4.
* **Group by month like the reference** (so the heading is a month and the card's date is new
  information). Not changed here: grouping is already a workspace setting
  (`groupEntriesBy: day | month`) and the default stays the day, which is what a capture log
  is read by. Worth revisiting with the same evidence when someone asks.

## Compliance

* `apps/web/src/shared/lib/date/format-captured-at.test.ts` — the stamp writes the whole
  moment (`2026年9月7日 周一 19:59`), keeps the year and the weekday, pads the clock, and
  answers an empty string to a timestamp it cannot read.
* `apps/web/src/pages/JournalPage.test.tsx` — the timeline still edits in place, keeps storage
  state behind settings, and the rest of the stream's behaviour is unchanged.
* Measured on the running application (`docs/guides/ui-probes.md`, `--seed demo`): the numbers
  in Consequences, with the card and the moment screenshotted in both reading and editing
  states.
* `pnpm verify` — the whole gate.
