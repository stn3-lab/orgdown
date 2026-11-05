# Values as Shapes — What a Number, a State and a Moment Look Like

> Status: **Landed** (`ADR-0257`) · Date: 2026-10-10
> Question: a `TODO`, a `[#A]`, a `:tag:` list and a `<2026-09-21 Mon>` are
> values, not punctuation. What does each look like when it is drawn as what it
> means, on both surfaces, and what exactly is left out?
> Related: `ADR-0043`/`ADR-0044`/`ADR-0295` (live and line preview, and the
> line about punctuation),
> `ADR-0057` (the reading surface draws the document), `ADR-0058` (a value reads
> as a chip), `ADR-0257` (the switch itself), `docs/design-system.md` §10,
> `docs/design/org-markup-rendering.md` (S2/S4)

## 1. The three modes, and the switch beside them

`editorMode` answers **how much of the file** is on screen while writing
(`ADR-0044`, `ADR-0295`):

| `editorMode` | The writing surface | The file |
| :--- | :--- | :--- |
| `source` | every character, always | untouched |
| `live` | the writing, with the syntax of the element the caret is in | untouched |
| `line` | the caret's line in source, every other line as writing | untouched |

`renderValues` is a second question, and it is why it is a second setting:
**are the things a line carries drawn as what they mean?**

| `renderValues` | The writing surface (`live` and `line`) | The reading surface |
| :--- | :--- | :--- |
| `false` (default) | as in `ADR-0044`: punctuation may go, values stay as written | as since `ADR-0057`/`ADR-0058`: five of the six are already shapes; a stamp is its own characters |
| `true` | the six values below, drawn the way the reading surface draws them | the same, plus a stamp said in words |

The reading surface never shows source — it has no caret and nothing to edit —
so its answer is the *reference*: what the writing surface draws when the switch
is on is what the reading surface already drew. The switch is the writer asking
for the reader's view; the source comes back according to the selected mode's
reveal boundary, and otherwise the shape stays drawn.

Nothing about the switch touches the file. The words on disk are the same in
every combination of the two settings; the editor holds the only copy and draws
over it (`ADR-0002` decision 5). Line preview participates in the same rule:
the caret's line brings its values back as written, while the lines around it
keep their shapes.

## 2. The six values, in both states

Written forms are what `packages/orgdown-core/src/org/values.ts` reads; the
shapes are what both surfaces draw. `[#A]` is one example of each rule.

| Value | As written | Drawn as a shape | What is left out |
| :--- | :--- | :--- | :--- |
| **Keyword** | `TODO 写东西` | `TODO` in a chip, in the state's colour | nothing — the word *is* the value |
| **Priority** | `[#A] 写东西` | `#A` in a chip | the two brackets |
| **Tag, headline form** | `写东西 :方法:技术:` | `方法`, `技术` as chips | the colon before each, and the one that closes the list |
| **Tag, hashtag form** | `写东西 #读书` | `#读书` as a chip | nothing — there are no delimiters |
| **Moment** | `开会 <2026-09-21 Mon 09:12>` | `2026年9月21日 周一 09:12` | the brackets and the ISO spelling |
| **Planning line** | `SCHEDULED: <2026-09-21 Mon>` | `计划 9月21日` (a deadline reads 「截止 …」) | the keyword and the stamp, which the sentence says |
| **Property drawer** | `:PROPERTIES:` / `:ID: 42` / `:END:` | `ID   42` as metadata rows | the wrapping; the pairs stay |

Two rules decide the details:

* **A value is drawn as a shape only when the shape loses nothing.** A stamp
  that carries a repeater or a warning period — `<2026-09-21 Mon +1w>` — keeps
  its characters, because 「重复」 has nowhere to go inside a spoken moment and
  dropping it would be the surface choosing which of the author's facts to keep.
  A drawer with no pairs is drawn as nothing at all.
* **What a shape cannot say in words, it says in tone.** `<…>` is a moment the
  agenda will find and `[…]` is a note about one; a spoken form cannot show the
  bracket, so the active stamp keeps the date tone and the inactive one is drawn
  quietly. The characters return with the caret.

## 3. The moment, said the way this application says dates

`§9` of the design system: *"Dates are written as they are spoken: `2026年9月7日
周一` in a heading, `9月7日 19:59` on a card. The ISO spelling is a file name, not
a label."* A stamp inside a sentence is the first case, so the year stays: a note
is read by somebody who may open it years later, and a date without its year is a
fact no surrounding text can recover. A clock and a range are said as they are
written (`09:12`, `09:30–10:30`).

## 4. What the two surfaces share

One reader, two hosts, the same class map:

| Question | Answered by |
| :--- | :--- |
| Which spans are values, and which of their characters are punctuation? | `readValueSpans` (`orgdown-core`) |
| Where does a drawing surface continue after a value? | `drawnEndOf` |
| What does a moment sound like? | `spokenStamp` |
| What does a planning line say? | `planningValueOf` (from `describeDue`) |
| What do a document's properties look like? | `PropertyList` |
| How is each one coloured? | `ORG_TOKEN_CLASSES`, `SPOKEN_TIMESTAMP_CLASSES`, `DUE_TONE_CLASSES` |

A second answer to any of these is a surface that can disagree with the other —
which is what the reading surface's own bracket-stripping and colon-hunting used
to be, and both are gone.

## 5. What this deliberately does not do

* **No rich-text model.** The file stays Org text; the shapes are decorations
  over it, never a replacement (`ADR-0002`, `org-markup-rendering.md` §3.2).
* **No glyphs invented for keywords.** A `TODO` is a chip with the word in it,
  not a checkbox glyph: an icon would be a second vocabulary for a fact the file
  already spells (`ADR-0058`).
* **No change to `source` mode.** Every character, always — that is what the
  mode is for, and it is how somebody who wants the file sees the file.
* **No export change.** The export renderers were converged on the same grouping
  in `ADR-0063`; a shape that made an export disagree with the screen would be a
  defect of this work rather than a design choice in it.

## 6. How to look at it

```bash
pnpm dev:demo          # 设置 ▸ 编辑模式 ▸ 「把值画成形状」
node scripts/values-shape-probe.mjs   # 同一件事，在真打包应用里自己走一遍
```

Open a note with all six values, turn the switch on, and check the four things a
person would check by hand:

1. the values read as what they mean (and a stamp reads as a date);
2. clicking into one brings its writing back, and clicking out draws it again;
3. switching the setting leaves the caret where it was;
4. saving writes nothing new — open the file beside it and compare.
