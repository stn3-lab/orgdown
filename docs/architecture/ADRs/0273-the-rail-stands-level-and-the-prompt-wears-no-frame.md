# ADR-0273: The Rail Stands Level, and the Prompt Wears No Frame

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (fourth pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0271` (the stream's rhythm, the `回到底部` circle, the
  prompt's focus ring), `ADR-0268` (the rail's destination rows)
* **Scope**: `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/app/styles/index.css`, `scripts/*-probe.mjs`,
  `docs/design-system.md`

## Context

Four passes fixed what the window *is*. This one fixes how it is drawn — the
things a reader calls "not refined" without being able to name them, measured
against the prototype at the same size:

* the rail's marks were Lucide glyphs chosen for their meaning rather than their
  drawing — a book, a pen over a page, a clipboard — at the size of the word
  beside them, and the rail began 12px lower than the card it belongs to;
* the week card sat under the destinations, where it read as a fourth one with a
  number in it;
* the journal's prompt drew a 2px indigo rectangle whenever it held the caret,
  which is always: it opens focused, so the "focus ring" was a permanent frame
  around the page's main writing area;
* the way back from a long scroll was a bare circle with an arrow, and a circle
  over a panel is a mystery until it is pressed;
* ten pixels between two records of one day, and a chevron that sat under the
  date it belonged to because an icon has no baseline to align to.

## Decision

### 1. One mark per destination, one size smaller than its word

| Row | Glyph | Why this one |
| :--- | :--- | :--- |
| 随记 | three lines with a dot on each | a list of moments, which is what a journal is |
| 文稿 | a page with a folded corner | a document, not a notebook somebody is writing in |
| 待办 | three lines, two with a tick | tasks are lines of which some are done |

The mark is **14px beside a 13px word**, drawn at 75% ink until the row is the
one the reader is on. A glyph at the size of its label competes with it: the rail
is read by its words, and the mark only says which kind of place each word is.
The settings row at the foot follows the same measure, because it is the same
kind of row.

### 2. The rail begins where the card begins

The rail's top padding is 2px, the same as the prototype's, not 12. Two columns
that start at the same height read as one window; a rail that starts lower reads
as something hanging from the title bar.

### 3. The week stands above the destinations

The week card is the rail's first object, with 16px under it before the three
destinations. A report is read before a map is walked, and the gap keeps a card
with a number in it from reading as a fourth place. The rail's body — card and
destinations — is one scrollport, so a short window scrolls the whole rail rather
than only its list.

### 4. The prompt states focus with the caret, not with a ring

`[data-field]:has(textarea:focus-visible)` draws a 2px ring around the field that
holds the caret. That rule is right for a field somebody tabbed into. The journal
prompt is not: it takes the caret on mount, on every visit, so the ring was
permanent — a rectangle around the page's writing area, which the reader
correctly called tacky.

The prompt now carries `data-field-focus="caret"`, which the stylesheet reads as
"this field states itself". Its state is:

* **the caret**, which marks the place by existing;
* **the axis going solid** — the dashed rule under the words, and the dashed
  capsule around `现在`, become solid while the field holds the caret. A record
  that is being made stops being a guess; the detaching panel's edge steps from
  `border-subtle` to `border-default`, and its one word takes primary ink.

The exemption is not a word in a stylesheet that nobody checks: `focus-ring-probe`
measures the cue a declared field promises, and a declared field with no cue fails
like a field with no ring.

### 5. The way back is a pill with a word

`回到底部` becomes `回到最新`, drawn as a 32px pill: a 16px arrow, 6px, the
word, a hairline and one shadow, standing 10px above the composer it belongs to.
It is the only control on the page that moves the reader somewhere they cannot
see, so it says where it goes.

### 6. One day is one passage

The rhythm of the stream is now: **0 above, 4 below** for a record, 12 between a
day's heading and its first record, 20 between days. Ten pixels between two
records made one day look like a list of separate events; four makes a day read
as one passage, and the day break is what says the page has moved on.

The day heading aligns its chevron with the date on the cross axis and gives the
mark a 16px box of its own, so the icon is neither sitting below the date (a
baseline row has no baseline for an `<svg>` to sit on) nor moving it when the day
folds.

## Consequences

* `AppSidebar.test.tsx` asserts the 14px mark, the card above the nav, and the
  body as the scrollport instead of the nav. `theme-toggle-probe` asserts the
  rail's first row within 2px of the card's top edge.
* `focus-ring-probe` gained a second kind of row: a field that declares the caret
  as its focus state must show the cue it declares. `journal-direction-probe`
  asserts the prompt draws no outline, that its axis is solid while it writes,
  and that the way back is a pill with a word in it.
* `continuous-stream-probe`'s rhythm assertions moved from 4/6 to 0/4. The day
  spacing did not move, which is the point: the change is *inside* a day.
* `icon-style-probe` still holds — 14px is a declared size — but its note now
  says that the rail's destinations are drawn at `text-label`'s icon size rather
  than at 16px.
* The composer still autofocuses and still accepts a caret before the workspace
  resolves (`ADR-0259`); nothing about writing changed, only what writing looks
  like.
* `回到底部` no longer exists as a name: tests, the direction probe and
  `docs/design-system.md` say `回到最新`, because the destination is the newest
  record rather than the bottom of a box.
