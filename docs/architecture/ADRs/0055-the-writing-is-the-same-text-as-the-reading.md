# ADR-0055: The Writing Is the Same Text as the Reading

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/design-tokens/src/tokens.css` (`--font-content`),
  `packages/orgdown-core/src/org/structure.ts` (`blockPanelOf`),
  `apps/web` (`features/org-editor/model/editor-extensions.ts`,
  `features/org-editor/model/{live-preview,editor-extensions}.ts`,
  `shared/components/{OrgText,org-block-classes}.ts`); `F-OE-003`, `F-OE-004`;
  `ADR-0044` (the editing surface), `ADR-0046`/`ADR-0048` (the reading surface and the panel),
  `ADR-0052` (code is drawn as code); `docs/design-system.md` §4

## Context

The two surfaces were measured in the running app (`docs/guides/ui-probes.md`), with the same
sentence and the same viewport:

| Surface | Font family asked for | Size / line height | Width of a sample string |
| :--- | :--- | :--- | :--- |
| Editor (`apps/web`, `.cm-content`) | **`monospace`** | 16px / 22.4px | 220.82 |
| Reading surface (`.font-content`) | the content stack | 17px / 26px | 207.25 |
| The rest of the interface | the interface stack | 16px / 24px | 196.28 |

Three facts fall out of that table:

1. **The editor was monospaced.** Nobody chose it: CodeMirror's base theme draws `.cm-content` in
   `monospace`, and our theme never said otherwise. Writing a note and reading it back changed the
   face of every letter, and changed the rhythm of every line.
2. **The sizes differed too** — 16/22.4 against 17/26 — so a paragraph occupied a different
   number of lines in the two views of the same file.
3. **The content stack was a second stack.** `--font-content` listed the same families as
   `--font-sans` in another order, with `Helvetica Neue` dropped, and it resolved to a different
   face: 207.25 against the interface's 196.28 for the same string at the same size.

Obsidian's own developer documentation states the principle the app was missing (R47):
`--font-text-theme` is "Font used for text in the editor", and `--font-monospace-theme` is "Font
used for monospaced content such as **code blocks and inline code**". Text has a text face; the
mono face is not "the editor's face", it is the face of content whose characters line up.

## Decision

### 1. One text face

`--font-content` is `--font-sans` — the same stack the rest of the interface asks for — and the
editor's `.cm-content` is drawn in it. The reading surface keeps using the same variable, so the
sentence a person writes and the sentence they read back are the same sentence in the same face.

### 2. One size and one rhythm

The editor's text is `--text-body` (17px) with a line height written as a **ratio** (1.529 = 26/17)
rather than as the token's absolute 26px: the ratio gives the reading surface's rhythm at body
size while still scaling with the heading sizes the theme sets in `em`. A fixed line height would
have clipped a 1.5em heading.

### 3. The mono face is for what has to line up

* **Code** — inline code spans (already the mono face), and a `#+BEGIN_SRC`/`EXAMPLE`/`EXPORT`
  block, whose panel now carries `font-mono` in `org-block-classes.ts`. The reading surface got
  that for free from `<pre>`; the editor got nothing, so the same block was monospaced when read
  and proportional when written.
* **A table's source**, while it is on screen — in source mode always, in live preview when the
  caret is inside it. This one is ours and not Obsidian's: our tables are aligned by counting
  characters (`Tab` aligns by display width, and the file keeps the spaces), so the pipes are
  drawn in the face where a column is a column. When the table is drawn as a grid, the rule does
  not apply — nothing needs to line up.

### 4. "Which blocks are code" becomes one function

The reading surface, the editor's panel and the editor's mono rule were three copies of the same
three-name list. They are now `blockPanelOf` in `packages/orgdown-core/src/org/structure.ts`,
which is case-insensitive the way Org is (`#+begin_src` is `#+BEGIN_SRC`), and which answers
`null` for a block with no panel of its own rather than pretending everything is code.

## Consequences

* Opening a note for writing no longer changes its typography. Measured after the change: the
  editor is 17px/25.993 and its sample string measures 207.25 — the reading surface's 17px/26 and
  207.25, to two decimals.
* Source mode also benefits: a table and a code block are drawn in the mono face there, which is
  where "line up" matters most, because that is the file itself.
* Two copies of a rule remain where the copy is *data* rather than logic — the design tokens — and
  one copy that mattered (which block names are code) is gone.
* `docs/design-system.md` §4 gains the rule, because the next person who wonders why the editor is
  not monospaced should find the answer where the type scale lives.
* A person who actually wants a monospaced writing surface has lost that by default. That is the
  deliberate trade: the two surfaces agreeing is worth more than either habit, and `设置 → 编辑 → 编辑模式`
  still offers source mode, which shows the file itself.

## Alternatives considered

* **Keep the monospaced editor (the Emacs habit).** Defensible for Org — columns and indentation
  are meaningful — and it was the state of the app. Rejected because it makes writing and reading
  two different-looking documents, which is the thing this program exists to remove, and because
  the habit is Emacs's, not the format's: Org files are read in prose fonts by every other reader
  people use.
* **Monospace everything, including the reading surface.** One face, and the wrong one: a note is
  prose.
* **A setting for the editor's face.** Obsidian has "Text font" and "Monospace font" settings, so
  this is where they lead eventually. It is not the first move: a setting with one sensible answer
  is a question nobody asked, and the default has to be right before it is configurable.
* **Keep the second content stack and only change the editor's family.** The measured 207 against
  196 would have stayed: the reading surface would have been in the content stack while the
  interface around it was in another.

## Compliance

* `apps/web/src/features/org-editor/model/editor-extensions.test.ts` — the theme draws `.cm-content`
  in `var(--font-content)` at `var(--text-body)` with a ratio line height.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — a table's source lines are the three
  pipe lines in the mono face while the caret is in it, none once it is drawn, and all three again
  in source mode; a code block's body is drawn in the mono face.
* `packages/orgdown-core/src/org/structure.test.ts` — `blockPanelOf` answers code, quotation and
  "no panel", and reads the name in any case, as Org does.
* Measured in the running app after the change: editor and reading surface both 17px with a 26px
  line box and an identical 207.25 sample width; a table's source in the editor is
  `font-mono` at 17px with its pipes aligned; a code block is `font-mono` at 15px on both
  surfaces.
* `pnpm verify` — the whole gate.
