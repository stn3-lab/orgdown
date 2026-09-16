# ADR-0121: The Margin Belongs to the Document

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{editor-margin,folding,block-drag,editor-extensions}.ts`,
  `features/org-editor/ui/OrgEditor.tsx`,
  `widgets/journal-stream/JournalBlock.tsx`); `F-OE-003`, `F-OE-004`, `F-CI-001`;
  `ADR-0054` (the fold marker), `ADR-0094` (a block is moved by its handle), `ADR-0055`
  (the writing is the same text as the reading), `ADR-0050`; `docs/design-system.md` §"Reading
  and writing one document"

## Context

The editor keeps a column to the left of the writing, and two things live in it: the chevron
that says a heading folds (`ADR-0054`) and the handle that says a block can be picked up
(`ADR-0094`). Measured on the running application: `.cm-foldGutter` is 14.4px and
`.cm-org-blockGutter` is 14.4px, so the writing starts **28.8px** to the right of the editor's
own left edge.

For a note that is right. A note is a document somebody arranges: sections fold, blocks move,
and the margin is where those two gestures are reachable.

The timeline uses the **same** `OrgEditor` for a different thing. An entry is a card in a
stream: it is read, clicked, rewritten in place, and what gets arranged is the entry itself, by
its card's menu. The margin came along with the editor, and it is empty there — both gutters
draw their markers only on hover (R44/R45) — so the only thing it does is move the text.

Measured on the running application (the `corpus` dataset, `/`), the entry's reading text
starts at **x = 454**; clicking it replaced the reading with an editor whose `.cm-line` started
at **x = 482.8**. The text jumped sideways 28.8px at the moment of the click, and the two
columns that caused it were invisible. Reported from the running application as "a margin
appears when I click into an entry".

That is the same defect `ADR-0055` names, one axis over: the writing and the reading are meant
to be the same text — same face, same size, same rhythm — and a paragraph that moves when you
click into it is the interface telling the reader that something changed when nothing did.

## Decision

### 1. The margin belongs to the surface that arranges something

A document's editor keeps it. That is the note page, unchanged.

### 2. A field in a stream has no margin

The entry editor on the timeline is drawn without it, so the writing starts exactly where the
reading started. The entry is a field: read, clicked, written, left. It is not a page you
arrange sections on.

### 3. What is dropped is the column, not the ability

`orgFolding({ gutters: false })` keeps the fold service and the fold chip: a heading folded by
keyboard still shows `…` where the text is hidden, and the chords (`Cmd-Alt-[`, `]`) still
work — verified in a browser by folding a heading inside an entry editor. Only the always-empty
column goes.

The block drag goes **with** its gutter, because the gesture starts in the gutter: with no
handle there is nothing to press. An entry therefore no longer reorders its own paragraphs by
hand. Its reordering is the stream's — the card's own 上移/下移 — and a paragraph inside a
three-line entry is not a document anybody arranges. Named here rather than discovered later.

### 4. One option, one name, read in one place

`EditorMarginOptions` (`gutters?: boolean`, in `model/editor-margin.ts`) is what
`orgFolding`, `orgBlockDrag` and `orgEditorExtensions` read, and `OrgEditor` passes it down:

```tsx
<OrgEditor gutters={false} … />
```

Absence means "draws the margin", so the note page's call site does not change and cannot
drift — a second surface that is a field asks for `false` and gets the same treatment.

### 5. Nothing else about the entry's editing changes

Live preview, tables, media, link completion, undo, `Cmd+Enter`/`Esc`, and the link menu are
the same editor. This decision removes 28.8px of column, not a mode.

## Consequences

* Reading → writing no longer moves the text: measured 454 → **454** on the timeline, with no
  gutters in the entry's editor.
* The note page is untouched: measured `.cm-foldGutter` at 312, `.cm-org-blockGutter` at 326.4
  and the text at 340.8, i.e. a document still has its margin and both gestures.
* Folding inside an entry still works and still says so: with the caret on a heading in an
  entry editor, `Cmd-Alt-[` produced the `…` chip.
* **Deliberate, and named**: an entry's paragraphs can no longer be reordered by hand, and an
  entry shows no fold chevron (the chord is the way). If a future surface wants one of the two
  without the other, that is a second option, not a second editor.
* A field that is not a stream — a dialog's long-text field, say — has no reason to ask for
  `false`: the flag is about *what the surface is*, not about how narrow it is.

## Alternatives considered

* **Keep the margin and accept the jump.** Rejected: the two states are the same text
  (`ADR-0055`), and the thing that moves is invisible even after it has moved.
* **Outdent the margin in the entry** (a negative left margin, so the chevrons live in the
  timeline's own padding). Measured, the column would run from x = 425.2 — 17px to the left of
  the day heading it sits under, and over the padding the column keeps for the ruler — and the
  hover zone of a gesture nobody uses in an entry would be the widest target in the stream. It
  also keeps two gestures the surface does not want, and pays for them out of another page's
  layout.
* **Give the gutter a zero width when the document has nothing foldable.** The width is a theme
  constant, and the honest version of "no invisible furniture" is not to draw the furniture.
* **Half of it: drop only the handle gutter** (the jump becomes 14.4px). Rejected: a jump half
  as large is the same defect, and a fold chevron inside a three-line entry is as idle as a
  block handle.
* **Use a plain textarea for entries**, the way the composer does. Rejected: an entry is Org
  text and the timeline shows it as such — tables, links, media, live preview. The editor is
  what makes a long entry editable at all, and the composer is a plain field because it writes
  one line at a time.
* **A second, entry-only editor component.** Rejected: two editors would be two of everything —
  decorations, widgets, history, the link menu — kept in step by hand.

## Compliance

* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — an editor draws the fold gutter and
  the handle gutter by default, and `gutters={false}` draws neither while the text is still
  there.
* `apps/web/src/pages/JournalPage.test.tsx` — clicking an entry opens an editor with no
  `.cm-gutters`, which is the flag's whole purpose (the test reads the editor's own root, since
  the gutters are siblings of `.cm-content`).
* Measured on the running application (`docs/guides/ui-probes.md`, the `corpus` dataset): the
  numbers in Consequences — 454 = 454 on the timeline, the note page's 312/326.4/340.8
  unchanged, and the fold chip appearing when the keyboard chord is used inside an entry.
* `pnpm verify` — the whole gate.
