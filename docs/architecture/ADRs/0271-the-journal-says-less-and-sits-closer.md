# ADR-0271: The Journal Says Less, and Sits Closer

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (third pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0269` (the composer was described as wearing
  `新记录 · 写进今天`; the detached state was a full-width bar)
* **Scope**: `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`,
  `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/shared/hooks/use-auto-hide-scrollbar.ts`,
  `packages/design-tokens/src/tokens.css`, `apps/web/src/app/styles/index.css`,
  `scripts/*-probe.mjs`, `docs/design-system.md`

## Context

`ADR-0269` gave the journal its two directions and one composer, and moved the
page's explanation off the page. What it left behind was a smaller version of the
same habit: labels that named the obvious, and a rhythm that treated every record
as a card.

Read on the real page, the problems were:

* **`捕获` stood on every record.** Every row in the stream is a capture; a label
  that is always the same is not information, it is decoration with a coloured
  dot.
* **`新记录 · 写进今天` explained the box.** The composer already has a hollow
  node, a dashed track and a placeholder that says what to write. The line
  repeated all three in words.
* **The edit state printed its own shortcuts** — `Cmd/Ctrl + Enter 保存 · Esc
  取消` — under a row that is already a text field with a save and a cancel.
* **The rows were far apart.** 7px above the text, 8px below, 28px between days
  and 16px under a day heading; a day of five short notes read as five cards.
* **The composer was one row** (about 28px of writing) and, once detached, was a
  translucent bar with a gradient: it faded into the card it floated over, which
  is the opposite of what a floating layer should do.
* **Nothing led back.** A reader who scrolled up to reread last week had to find
  the end of the stream again by hand.
* **The scrollbar was invisible while scrolling.** A 20% ink thumb, 8px wide with
  a 2px transparent inset — 4px of paint — fading after 700ms. Three separate
  decisions each said "quiet"; together they said "gone".

## Decision

### 1. A row names itself only when it is more than a capture

`data-entry-kind` is drawn for two cases only:

| Row | Label | Dot |
| :--- | :--- | :--- |
| a note captured from reading (`captureSource`) | `读到这里` | teal |
| a checklist line (`- [ ] …`) | `下一步` | amber |
| anything else | — | — |

The two that remain answer a question the row cannot answer by itself: where the
text came from, and whether it is still open. The default label is gone, and so is
the fallback branch that used to produce it.

### 2. The composer is a box, and says one word

* Two rows of writing (`rows={2}`, `min-h-[3rem]`), so a first sentence does not
  immediately scroll.
* At the live end it is a record row: the `现在` time capsule, the dashed track,
  the hollow node, the placeholder. No `新记录 · 写进今天`.
* Detached, it becomes a **panel of its own** rather than a bar: 12px radius
  (`rounded-overlay`), `bg-prompt-surface`, one `border-border-subtle` hairline,
  `p-3`, and `shadow-overlay`. It is an object above the plane, and it reads as
  one. `prompt-surface` is the plane's own neutral in the light appearance and
  one step up from the card in the dark one: a panel that floats over white
  paper cannot be white as well. The single word `现在` — not `新记录`, and
  deliberately not `font-mono` — says when the text will land without
  re-describing the box.
* The slot around the panel paints nothing. It used to fade the card into the
  column with a gradient, which was there for a translucent bar; with an opaque
  panel the gradient's only remaining effect was to let the row behind it — a
  checkbox, usually — show through above the box.

### 3. The edit state is the row

The shortcut hint under an editing row is gone. `Mod-Enter` saves, `Escape`
cancels and leaving the field saves; the buttons beside the row say the same two
things, and a keyboard reader does not need a caption to use a text field.

### 4. The rhythm is 4 / 6 / 20 / 12

| Gap | Before | After |
| :--- | ---: | ---: |
| above a record's text | 7px | 4px |
| below a record (track padding) | 8px | 6px |
| between two days | 28px | 20px |
| between a day heading and its first record | 16px | 12px |

Two records sit about 10px apart and two days 20px apart: a day reads as a block,
a record as a line. The mobile timestamp and the footer follow the same step.

### 5. `回到底部` appears only when there is somewhere to go

When the reader is more than 120px from the live end — the same threshold that
detaches the composer — a 32px circle is drawn above the panel, centred on it:
`bg-bg-content`, `border-border-default`, `shadow-card`, a 16px `ArrowDown`,
`aria-label="回到底部"`. It scrolls to the live end with `behavior: 'smooth'`
unless the reader asked for reduced motion. Arriving removes the condition, so the
button removes itself.

Activating it with the keyboard (`event.detail === 0`) also puts the caret in the
composer; a pointer click does not, so a phone does not raise its keyboard
uninvited. It is never drawn over search results.

### 6. The scrollbar is visible while scrolling

`--app-scrollbar-thumb` is 40% ink in light (`rgba(17, 24, 39, 0.4)`) and 34% in
dark (`rgba(255, 255, 255, 0.34)`), and `SCROLLBAR_FADE_MS` is 1200ms. The 8px
track, the 2px transparent inset and the transparent groove stay: the thumb is a
4px capsule that appears while the column moves and fades a beat after it stops.
A scrollbar that is hidden at rest is still the answer; one that cannot be seen
in motion is not.

## Consequences

* `[data-entry-kind]` no longer exists on an ordinary record. `JournalPage`'s
  tests and `continuous-stream-probe` assert the two surviving labels and the
  absence of `捕获`.
* The detached composer is a measured object: its radius, surface, hairline and
  shadow are probe-visible, and `theme-toggle-probe` asserts them in both
  appearances.
* `journal-direction-probe` asserts `回到底部` in three states: absent at the live
  end, present after scrolling away, and gone after the click; the offer is also
  absent over search results.
* A denser stream means the scrollport holds more of a day; the composer's
  detachment threshold and the sentinel that loads older records are unchanged,
  so nothing else had to move with the rhythm.
* The page still explains nothing. If a future affordance needs a caption under
  it, the affordance is what should change.
