# ADR-0057: The Reading Surface Draws the Document, Not the Syntax

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/components/{OrgText,org-heading}.ts`,
  `features/org-editor/model/editor-extensions.ts`); `packages/orgdown-core`
  (`org/{inline,drawers,document}.ts`); `F-OE-003`, `F-OE-009`; `ADR-0044` (live preview),
  `ADR-0046` (the reading surface draws from core), `ADR-0055` (one text face),
  `docs/design/org-markup-rendering.md` (`S1`)

## Context

`ADR-0044` taught the *writing* surface to draw a heading as a heading: the stars go, and the
level is carried by the size of the type. The reading surface never got the same treatment. It
drew one line of text per line of the file, so a note read like this:

```
* 为什么有效
  忘记不是失败，是间隔本身在起作用。…
* 怎么安排 :方法:
  :PROPERTIES:
  :CUSTOM_ID: schedule
  :END:
```

Three things are visible in that extract that a reader did not ask for: the stars that say how
deep a heading is, and the two lines that say where a property drawer starts and stops. Obsidian's
reading view is defined by the opposite — "shows your note **without** Markdown syntax" (R36) —
and `docs/design/org-markup-rendering.md` §4 `S1` has been saying the same thing about this
surface since the beginning: *the reading surface drops the marker punctuation*.

The two surfaces had also drifted in a second way: the writing surface's heading sizes were six
hard-coded numbers inside a CodeMirror theme, and the reading surface had none at all. One
document, two answers.

## Decision

### 1. A heading is drawn as a heading

The stars — and the space Org requires after them — are markup, and the level is carried by type.
Both surfaces take the prefix length from one function in core (`headingPrefixLength`), so they
cannot hide different amounts of the same line, and both take their sizes from one list
(`ORG_HEADING_EM` in `apps/web/src/shared/components/org-heading.ts`: 1.5em down to 1em, six
steps, weight 600). The editor's theme builds its six rules from that list; the reading surface
builds its six classes from it.

The line is still **one element**. A section link lands on a heading line and the outline marks
it, so hiding the stars must not turn one line into three nodes.

### 2. A property drawer is metadata, not three lines of keywords

`:PROPERTIES:` and `:END:` are the drawer's punctuation: they go. What stays is what the document
says about itself, drawn quietly — the key in the disabled ink at `text-label`, the value beside
it — which is what a reader is looking for when they open a drawer at all.

Two limits are deliberate:

* **Only `PROPERTIES`.** A `:LOGBOOK:` is a record of what happened — `CLOCK:` lines, state
  changes — and drawing it as a key/value panel would be inventing a structure nobody wrote. A
  drawer we do not understand stays as it was written.
* **Everything inside is shown**, including `:ID:` and machine stamps. Which properties are
  "noise" is a judgement about somebody's file, and a reading view that silently dropped keys
  would be a reading view that lies about what the file says.

### 3. One property rule, in core

The pattern that decides what a `:KEY: value` line is lived inside the document parser.
`parseDrawerProperty` now owns it (`packages/orgdown-core/src/org/drawers.ts`) and the parser uses
it too, so a line cannot be a property in a heading's preamble and prose in the reading surface.
`drawerProperties` reads the range a drawer occupies, delimiters excluded; an unclosed drawer runs
to the end of the document, exactly as `findDrawers` reports it.

### 4. What is left as written, on purpose

The reading surface still draws these three things as they are written in the file, and each is a
*value* rather than punctuation — which is why none of them is swept up here:

* the `TODO` keyword on a heading (`TODO 把这套安排整理成模板`) — it is the task's state;
* a planning line (`DEADLINE: <2026-09-21 Mon +1w>`) — it is when something is due;
* a headline's tags (`:方法:`) — they are how the note is filed.

Each of them already has a better rendering somewhere else in the application (the task list, the
timeline's date chips, the tag pills in search), and borrowing those is its own decision with its
own consequences for the timeline. They are named here so that "the reading surface is done" is
not claimed on their behalf.

## Consequences

* Reading a note and writing it now agree about what a heading is, and about what it looks like —
  the same six steps, from one list.
* Two existing tests had to change, and that is the honest signature of a behaviour change: they
  asserted `* Detail` / `* Summary` in the reading surface. They now assert the text *and* that the
  stars are gone.
* A drawer's lines are no longer individually addressable in the reading surface, so a link that
  lands exactly on a `:CUSTOM_ID:` line would highlight nothing. Section landings are headings, so
  nothing in the application does that today.
* The editor's theme and the reading surface's class list are one source, so the next heading-size
  change is a change in one file.

## Alternatives considered

* **Leave the file as it is** (the state until now). It is defensible — "the file is the truth"
  (`ADR-0002`) — and it makes reading a note the same work as reading the file, which is what a
  reader opened the reading view to avoid.
* **Hide everything the parser knows about**, including keywords, planning lines and tags. It is
  the tidiest reading view and it would mean deciding, in one go, how a task's state, a deadline
  and a tag should look — three decisions that each touch surfaces this ADR does not.
* **Draw the reading surface with a second renderer** (an HTML renderer of our own). There is
  already one renderer (`OrgText`) shared by the timeline, the note page and the hover preview,
  and the exporter as a third; a fourth would be four places to keep in step.
* **Give the reading surface its own heading sizes.** The two surfaces are the same document at
  two moments; they were already made to agree about the text face (`ADR-0055`), and a second scale
  would be the same disagreement one level up.

## Compliance

* `apps/web/src/shared/components/OrgText.test.tsx` — a heading is drawn without its stars at its
  level's size and is still one line; a property drawer shows its keys and values and not its
  delimiters; a `:LOGBOOK:` is left as written.
* `apps/web/src/shared/components/org-heading.test.ts` — the six steps run 1.5em to 1em, every
  level carries the body's leading ratio, and a level outside the scale is clamped rather than
  dropped.
* `packages/orgdown-core/src/org/drawers.test.ts` — a property is a key and a value (empty value
  allowed), a line without a key is not one, and a drawer's properties come back in order with the
  delimiters excluded, including for a drawer that never closed.
* `apps/web/src/pages/NotePage.test.tsx` — landing on a section still marks the heading's line, and
  the marked line no longer contains the stars.
* `apps/web/src/features/org-editor/model/editor-extensions.test.ts` — unchanged, and passing: the
  writing surface's theme still draws `.cm-content` in the content face at the body size, with its
  heading rules now generated from the shared list.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): the demo note's headings
  render at 25.5px with no `*` anywhere in the text, and `:PROPERTIES:`/`:END:` are gone while
  `CUSTOM_ID  schedule` is drawn as metadata.
* `pnpm verify` — the whole gate.
