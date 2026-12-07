# Org Markup Rendering — Why Logseq Looks Better Than Us

> **Wave 1B note**: the export renderer (`packages/orgdown-export`) and the import
> migrators (`packages/orgdown-import`) were removed with the import/export
> pipeline. References to them below are historical; the reading surface in
> `apps/web` is now the only renderer of Org markup.

> Status: Proposed · **S1 landed** (`ADR-0043`, and `ADR-0057` for the reading surface's headings and property drawers) · **S2 started** (`ADR-0046`: grouping in core, the reading surface draws from it) · **S3 landed** (`ADR-0044`, `ADR-0047`, `ADR-0048`, `ADR-0053`: live preview, drawn blocks, bullets — the remaining work is `S2`'s convergence and `S4`'s typography budget) · Date: 2026-09-15
> Question: 同样是 Org 文件，为什么 Logseq 渲染得比我们高级？别的可编辑笔记软件用的是什么技术方案？
> Research: `docs/research/references.md` — R25 (`org-hide-emphasis-markers`), R26 (CM6 decorations),
> R27 (Obsidian = CodeMirror), R28–R30 (Logseq: mldoc + block tree), R31 (Notion blocks),
> R32 (ProseMirror), R33 (org-modern)
> Related: `ADR-0002` (the Org file is the single source of truth), `ADR-0006`/`ADR-0013` (editor),
> `docs/design-system.md`, `packages/orgdown-export`

## 1. The short answer

Not a library gap. We use the same editor family as Obsidian (`ADR-0006`: CodeMirror 6), and
Obsidian's own docs say what we say: **CodeMirror is the text editor** (R27).

The difference is that Logseq stops treating the file as text and starts treating it as
**a tree of blocks whose contents are parsed** (R28–R30). Everything visible follows from that:
each block's text is turned into typed inline nodes, and each block is rendered as a real
element — a list is a list, a quote has a bar, a table is a table, an image is an image.
Markup characters are hidden while you are not editing that block.

We do the opposite in the place people read: we keep the raw line and colour some of its
spans. That is syntax highlighting. Logseq is rendering.

## 2. What our code actually does today

Three surfaces, and only one of them renders.

| Surface | Code | What it does |
| :--- | :--- | :--- |
| Reading (timeline, note) | `apps/web/src/shared/components/OrgText.tsx` + `org-token-classes.ts` | Colours tokens per line. Colours only — no lists, no tables, no quotes, no emphasis. |
| Editing | `apps/web/src/features/org-editor/model/highlight.ts` | CM6 decorations, the same token classes. Colour only. |
| Export / print | `packages/orgdown-export/src/html.ts` | **A real structural renderer**: lists, `<blockquote>`, `<pre><code>`, tables with alignment, checkboxes as disabled `<input>`, footnotes with back-links. |

So the renderer exists. It is just not used where people read.

Two more facts sharpen this:

* **Emphasis had no token at all.** `OrgTokenKind` (`packages/orgdown-core/src/org/inline.ts`)
  listed `heading`, `keyword`, `keyword-done`, `priority`, `tag`, `link`, `timestamp`, `code`,
  `drawer`, `block-reference`, `checkbox*` — no `bold`/`italic` — so `*bold*` rendered as
  asterisks around coloured text in every surface. *(Since fixed: `ADR-0043` added the four
  emphasis kinds plus the marker token, so the reading surface now draws `*加粗*` as 加粗 and the
  editor keeps the markers on screen. The export renderer's `INLINE_PATTERN`
  (`packages/orgdown-export/src/html.ts:64`) still does not match emphasis — that is `S2`.)*
* **The timeline is a reading surface by default.** `JournalBlock.tsx:487/556` flips between
  `OrgEditor` and `OrgText`; the editing surface only appears once the entry is opened. What the
  user sees most of the time is the colouring renderer.

## 3. The survey

| App | Editor technology | What the model is | How formatting appears | What it costs them |
| :--- | :--- | :--- | :--- | :--- |
| **Logseq** (R28–R30) | CodeMirror **5** + `mldoc` (OCaml/Angstrom) | A tree of blocks in DataScript (a Datalog DB); the `.md`/`.org` file is the on-disk spelling | Blocks are parsed into real inline/block elements; markup appears only for the focused block | Their own parser, block identity, and constant file↔model reconciliation (`startPos`/`endPos`) |
| **Obsidian** (R27) | CodeMirror **6** | The file itself | **Live Preview**: CM6 decorations hide markers on lines you are not editing | Per-construct decoration work — but no model change |
| **Emacs Org + org-modern** (R33) | Emacs font-lock + text properties | The file itself | Markers hidden, keywords replaced by glyphs, tags as pills | Display-only; nothing else in the ecosystem sees it |
| **SilverBullet** (R34) | Browser Markdown editor + Lua space scripts | The file itself | Live preview while editing | Same family as Obsidian, plus a scripting layer |
| **Notion** (R31) | Proprietary block editor | Blocks, not files | Nothing to show: there is no markup text in the first place | No plain-text file format at all — export is a conversion |
| **ProseMirror family** (Outline, Craft-like; R32) | ProseMirror | A schema'd document tree | The renderer *is* the document | The document must be modelled before it is written; Markdown round-trips are lossy work |
| **OrgDown (us)** | CodeMirror 6 | The Org file (`ADR-0002`) | Token colouring | Nothing structural yet |

### 3.1 Why Logseq specifically looks better — in order of how much it matters

1. **Text is parsed into typed nodes, and types render.** When `/italic/` becomes an `<em>`,
   both the markers and the ambiguity disappear. We keep the markers and paint them.
2. **Syntax is hidden while it is not the thing being edited.** This is not a Logseq invention:
   Org itself offers `org-hide-emphasis-markers` (R25), Obsidian's Live Preview does the same with
   CM6 decorations (R26, R27), and org-modern does it inside Emacs (R33). Hiding the marker is a
   mainstream Org-family decision. We show syntax always, in both surfaces.
3. **Block-level elements are real elements.** Indent guides, quote bars, tables as tables,
   images as images. Our reading surface turns a `| a | b |` row into a line of vertical bars —
   even though `@orgdown/orgdown-export` already knows how to render it.
4. **The look is a typography budget, not a colour budget.** Line height, vertical rhythm,
   weight hierarchy, marker alignment, glyphs instead of keywords (org-modern replaces `TODO`
   with a checkbox). Colour is the cheapest part of that list and it is the only part we spent.

### 3.2 The part we are not going to copy

Logseq's block graph is the one thing we deliberately refuse (`ADR-0002`: the Org file is the
single source of truth, readable and editable by Emacs and by `git diff`). Their model buys
addressable blocks and cheap animation, and it costs them a parser, a database and a permanent
reconciliation problem. Reasons 1–3 above do **not** require that model. Reason 4 does not
require it either. So this document proposes nothing that touches where the data lives.

## 4. Proposal

Four steps, ordered by cost. Each one is independently useful and independently shippable.

### S1 — Emphasis becomes a token (done: `ADR-0043`)

Add emphasis to the shared vocabulary rather than to the renderer:

* `packages/orgdown-core/src/org/inline.ts`: `OrgTokenKind` gains
  `emphasis-bold | emphasis-italic | emphasis-underline | emphasis-strike` (verbatim/code already
  exist as `code`), and `tokenizeOrgLine` learns Org's own rules: the opening marker must be at a
  line start or preceded by whitespace and followed by a non-space; the closing marker must be
  followed by whitespace, end of line, or punctuation; `=verbatim=` and `~code~` do not process
  inner syntax (R25).
* `apps/web/src/shared/components/org-token-classes.ts` gets the classes once, so reading and
  editing change together — that file exists precisely to keep the two from drifting.

The reading surface drops the marker punctuation; the editor keeps it. That surface is not
editable — clicking it opens the source in the editor — and Org reaches the same conclusion with
`org-hide-emphasis-markers` (R25). The rules are `org-syntax` §5.17 (R35), and every boundary case
in the tests was checked against `org-element-parse-buffer` in Emacs before it was written down.

Two findings came out of that check and are worth knowing before `S2`:

* Org's `POST` set is ASCII, so `*粗体*。` is **not** emphasis — in Emacs either. Chinese and
  Japanese writing without spaces gets emphasis only before a space or a line end. We match the
  reference implementation rather than showing emphasis Emacs does not read (`ADR-0002`).
* Nesting (`*a =b= c*`) is real in Org, and a flat token list cannot express it. The outer object
  wins today; the document tree is where this gets fixed.

### S2 — One renderer, two hosts (medium)

The reading surface should show structure, and we should not write a second parser to get it.

**Landed so far** (`ADR-0046`): the grouping lives in `orgdown-core`
(`org/structure.ts` — `blank` / `paragraph` / `table` / `block` / `drawer`, built from the rules
that already existed: `tableCells`, `findDrawers`, `listItemOf`), and the reading surface draws
from it — bullets for lists, a table as a table with a header, quotes and source blocks as
elements, with line numbers kept so checkbox toggling and link landings still work.

**Landed** (`ADR-0063`): the exporter reads `documentBlocks` too, so all three surfaces group
the document the same way. What it still owns are the things a *page* needs and a document does not
(footnotes with back-links, captions, `#+NAME:` ids, inline labels), and the editor still shows a table as source —
that needs a block-level widget. Both are named as their own slices rather than folded into this
one, because they change what people already have on disk or on screen.

### S3 — Live preview in the editor (larger, optional, and honest about its cost)

With CM6 the mechanism is documented and available (R26): `Decoration.mark` to style,
`Decoration.replace` to hide a marker range on lines the caret is not on, `WidgetType` to insert
an element (an image, a table, a glyph). Block widgets must be provided directly rather than
through indirect decorations.

Suggested default, so that this stays a tool and not a trick: emphasis markers hidden on
unfocused lines; tables, media and drawers stay as source until the setting is turned on. A
setting name in the existing settings surface keeps it honest and reversible.

### S4 — The typography budget (continuous)

Spacing, scale, weight and glyph choices belong in `docs/design-system.md` and the design tokens,
not in the renderer. Reason 4 above is where most of the "premium" feeling of Logseq actually
comes from, and it is the cheapest work in this list.

## 5. Non-goals

* No block graph as the source of truth (`ADR-0002` stays).
* No rich text stored in files — the file keeps being Org text a human can read and `diff`.
* No WYSIWYG-only mode in which the file cannot be edited as plain text.
* No second parser: `mldoc` exists because Logseq needed one; we already have two renderers and
  the fix is to converge them, not to add a third.

## 6. Reuse from the sibling repository

`/Users/san/Project/stn3/orgdown/orgdown-vscode` already carries the emphasis vocabulary we are
missing: `syntaxes/org.tmLanguage.json` has `#bold` and `#italic` scopes with fallback names
(`markup.bold.heading.1.fallback.org`), derived from its own template. That grammar's rules and
the fixture set are the natural acceptance suite for S1 — the same syntax, checked in two
products, is exactly what a shared token vocabulary is for.

## 7. Risks

* **Emphasis is genuinely ambiguous in Org.** The manual documents it: a `/` inside a sentence can
  close an emphasis started earlier (`/One may expect … ~user/?variable~ contains =/= …/`, R25),
  and `see /usr/ ok` really is italic (checked against Emacs, R35). The tokenizer follows Org's
  rules and fails visibly — leaving the characters alone — rather than guessing.
* **Hidden markers surprise people** who want to see the file. Mitigation: it is a setting, and
  the editing surface always shows the source.
* **Two renderers drift.** Mitigation: one token vocabulary in core, shared fixtures with the
  VS Code extension, and the existing class map as the single styling entry point.

## 8. What we need to decide

1. ~~Do we hide emphasis markers in the reading surface?~~ **Decided: yes** — `ADR-0043`.
2. Do we lift the structure walk into core and converge the two renderers (S2a)? *(Recommendation:
   yes — it is what makes the reading surface look like a document instead of a log.)*
3. Do we take live preview (S3), and with which defaults?

S2 and S3 have no record yet; when they are decided they get their own ADR (the working title was
*the reading surface renders, the editor decorates*).
