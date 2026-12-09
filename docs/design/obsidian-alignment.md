# Living With Obsidian — the Editing and Reading Surfaces

> **Wave 1B note**: the export renderer (`packages/orgdown-export`) and the import
> migrators (`packages/orgdown-import`) were removed with the import/export
> pipeline. References to them below are historical; the reading surface in
> `apps/web` is now the only renderer of Org markup.

> Status: **Program** — L1 and L2 are complete (`ADR-0044`, `ADR-0045`, `ADR-0047`, `ADR-0048`),
> L3 landed on 2026-09-15 (`ADR-0052`), and an optional whole-line reveal landed on
> 2026-11-01 (`ADR-0295`); §6 is what the rest of the work is, in the order we intend to do it
> · Date: 2026-09-15
> Decision: align our technology and behaviour with Obsidian, as closely as our plain-text
> source of truth allows.
> Research: `docs/research/references.md` — R26 (CM6 decorations and atomic ranges),
> R27 (Obsidian runs on CodeMirror), R36 (Obsidian's own views and modes), R37 (its formatting
> syntax)
> Related: `ADR-0002` (the file is the source of truth), `ADR-0006`/`ADR-0013` (the editor),
> `ADR-0043` (emphasis is markup), `docs/design-system.md`

## 1. What Obsidian actually does

Its own help says it in two sentences (R36):

* **Reading view** — "shows your note without Markdown syntax, offering a clean, readable format
  for focused review."
* **Editing view** has two *modes*. **Live Preview** — "shows formatted text inline while hiding
  most Markdown syntax. **When your cursor enters formatted content, the underlying syntax
  becomes visible for editing.**" **Source mode** — "displays all Markdown syntax exactly as
  written."
* The default is **Live Preview**, and the note in its docs is telling: "In many cases, Live
  Preview can eliminate the need to switch to Reading view."

And the technology underneath is one we already share: "Obsidian uses CodeMirror (CM) as the
underlying text editor" (R27). Live preview is built out of CodeMirror decorations — mark, widget
and replace — which the CodeMirror documentation describes as the sanctioned way to "style
content, replace content, or add additional elements", with `EditorView.atomicRanges` making
replaced ranges skip during cursor motion (R26).

So the gap was never the library. It was that we used decorations for **colouring** and stopped
there.

## 2. What we adopt

| Obsidian idea | What it means here | Where it lives |
| :--- | :--- | :--- |
| Live Preview as the default editing mode | The text draws as writing; the syntax of an element comes back while the caret is inside that element | `features/org-editor/model/live-preview.ts`, `editor-extensions.ts` (`orgDecorations`) |
| Line preview as a second writing mode | The caret's line is source while every other line stays drawn; a multi-line block reveals as a block | `shared/lib/settings/preferences.ts`, `features/org-editor/model/editor-extensions.ts` (`ADR-0295`) |
| Source mode for people who want the file | Every character, always; nothing hidden | same plugin, `mode: 'source'` |
| Reading view | Already ours: the journal card and the note reading surface | `shared/components/OrgText.tsx` |
| Switching mode without losing your place | The mode is a CodeMirror compartment, not a remount | `features/org-editor/ui/OrgEditor.tsx` |
| The choice travels with the workspace | `editorMode` in the workspace settings, like the journal's grouping | `shared/lib/settings/preferences.ts`, `workspace-settings.ts` |

### 2.1 L1 — landed

* **Emphasis** loses its markers on screen (`*bold*` reads as **bold**), and gets them back the
  moment the caret is inside it.
* **Headings** lose their stars and gain type: six sizes, stepping down toward the body text.
* **Links** with a label draw as the label; the file keeps the target.
* **Code and verbatim spans** keep the chip and lose the `=`/`~`: the background already
  says "this is literal", and the exporter has always written them without the delimiters
  (`codeSpanContents` in `orgdown-core` is the one rule).
* **Hidden ranges are atomic**, so the caret cannot sit inside characters nobody can see.
* The reveal rule is **per element**, not per line: an emphasis keeps both its markers or neither
  of them, because half an emphasis on screen is a syntax error.
* A whole-line reveal is available as the optional **line preview** mode (`ADR-0295`). It does not
  replace the per-element default and does not weaken the reason above: when line preview reveals a
  multi-line block, every line of that block is revealed together.

### 2.2 L2 — what "formatted text" still owes

The rest of what Obsidian's live preview draws is, for us, **widgets** — elements that replace
syntax with something better than text. Two of them have landed (`ADR-0045`); two have not.

1. **Checkboxes — landed.** `[ ]` is drawn as a control; ticking it writes `[X]` through the same
   `toggleCheckboxOnLine` the reading surface uses, so there is one rule for what "done" means.
2. **Media — landed.** A link to a picture, a recording or a film is drawn as the attachment,
   with the host's own renderer: the widget is a bare DOM node, and the editor portals the
   application's `AttachmentMedia` into it, which is the only way the component keeps the
   providers it reads the workspace through (`media-host.ts`).
3. **Tables — landed.** Drawn as a grid while the caret is elsewhere, source while it is in it
   (`ADR-0047`). The rows, the header and the alignments come from core (`tableContent`), and the
   same `OrgTable` component draws them here and in the reading surface — a table cannot change
   shape when it is clicked. Up and Down walk *into* a drawn table rather than over it, because
   CodeMirror's own motion steps past a block replacement.
4. **Blocks — landed.** Folded, `#+BEGIN_SRC python` remains on its native opener row as one source
   chip, with the body hidden and the same range available from the left gutter. Expanded, the
   opener and closer chips sit on the upper-left and lower-left edges of one rounded source frame
   while the body remains native text (`ADR-0335`, revised by `ADR-0337`). A quotation and a code
   block are drawn in three situations — read, written, and folded behind the opener — and two of
   those cannot share a component because their contents are still the user's text.

A widget is a place where the screen and the file differ, so each one owes a test that the
document did not change — and each one has to answer what a host sees when it *cannot* draw:
an attachment with no renderer is its name, never a hole.

## 3. What we deliberately do not adopt

* **Markdown syntax.** Obsidian is a Markdown editor; we are an Org editor (`ADR-0002`). What we
  copy is the behaviour of the surface, not its grammar.
* **A block graph as the model.** Their file is a projection of a database
  (`ADR-0002` forbids this here, and `docs/design/org-markup-rendering.md` §3.2 explains why it
  is not what makes them look good).
* **Rendering the file into HTML and editing that.** The document stays Org text; the view is
  decorations over it, never a replacement for it.
* **Their syntax-highlighting trade-offs.** Their docs note that Source mode and Live Preview "do
  not support PrismJS, and may render syntax highlighting differently" (R37). We have exactly one
  tokeniser and it feeds both surfaces, so there is nothing to differ.

## 4. Costs and risks

* **The screen and the file can differ.** That is the point of the mode, and it is also its
  danger: every hidden range must be atomic, every widget must be reversible, and the tests read
  the *document* — not only the DOM — wherever the two are meant to agree.
* **Reveal is per element, hiding is per element, and they must agree.** A marker hidden while the
  caret is inside its element would leave the user typing into invisible characters; the pairing
  is asserted in `live-preview.test.ts`.
* **Performance.** Decoration work happens over the visible ranges only, and the document's
  keyword declaration is read once per change in a state field rather than per viewport pass.

## 5. How we will know it worked

The test that matters is the one a person would run by hand: open a note with emphasis, headings
and links, and (a) read it without seeing markup, (b) click into any element and find the source
under the caret, (c) switch to source mode and find the file exactly as written, and (d) save
without the file having changed in any way that was not typed.

## 6. The program

"Closer to Obsidian" is not one change. It is six layers, and each one is worth shipping on its
own — which is also how they stay honest, because a layer is judged by a hand test rather than by
the existence of a module.

| Layer | What it is | Status | Record |
| :--- | :--- | :--- | :--- |
| **L1** Inline syntax reads as style | Emphasis, headings, links and code spans on the editing surface; the syntax returns when the caret enters the element | Landed | `ADR-0044` |
| **L2** Blocks are drawn as elements | Checkbox, media, table, `#+BEGIN_…` blocks | Landed | `ADR-0045`, `ADR-0047`, `ADR-0048` |
| **L3** Embedded languages | Code inside a block is drawn in the language the block names, with one grammar serving both surfaces | Landed | `ADR-0052` |
| **L4** Line-owned punctuation | The punctuation a line owns reveals with that line; an optional whole-line reveal is available separately | Landed | `ADR-0053`, `ADR-0295` |
| **L5** The application surface | The reading surface draws the document; hover preview; outline beside the editor; backlink context; fold all; reading width and type | Landed | `ADR-0056`–`ADR-0062`, `ADR-0069` |
| **L6** One walk, three hosts | The exporter reads the same grouping, so read, write and export cannot drift | Landed | `ADR-0063` |

### 6.1 L3 — embedded languages (landed)

`ADR-0052`. A `#+BEGIN_SRC python :results output` block holds Python, and both surfaces draw it
as Python through CodeMirror's own language descriptions — the mechanism Obsidian's editor uses
(R27, R42). Six colour roles, one tag-to-class map, one registry that a workspace pays for only
when a block names a language in it.

Two things about it are deliberately unfinished and named:

* The export surface was retired in Wave 1B, so the engine no longer serves a published page.
  It lives in `apps/web/src/shared/lib/code-highlight/` and is shared by the editor and the
  reading surface, which is what `ADR-0052` asked for.
* Emacs Lisp is drawn with the Lisp mode of the legacy set, which was written for Common Lisp.
  `defun` and the reader syntax come out right; buffer forms are drawn as the symbols they are.

### 6.2 L4 — line-owned punctuation, and an optional whole-line reveal

Obsidian's rule, as its own help states it: the syntax of what you are editing becomes visible
"when your cursor enters formatted content" (R36). Ours is the stricter version of the same
idea — per *element*, so an emphasis keeps both markers or neither — and the difference shows up
in one place: the punctuation that belongs to a **line** rather than to an element.

**Landed** (`ADR-0053`): an unordered list marker is drawn as the bullet the reading surface
draws, and an ordered marker is left as written — `3.` is a number the file contains, and
renumbering it on screen would be the editor inventing a value. The indentation stays on screen,
so nesting still reads as nesting, and the line is the element: the caret brings the `-` back,
the range is atomic, and a click on the bullet is a click in the text.

That closes `S3` of `docs/design/org-markup-rendering.md` for the punctuation we draw. What
remains is deliberate rather than pending: an ordered marker stays written, and the leading
whitespace of an indented block stays written.

This layer is **not** the same rule as Typora's whole-line reveal. L4 decides the reveal boundary
only for punctuation that belongs to a line; the default editor still reveals inline elements one
at a time. `ADR-0295` adds the whole-line boundary as the third, opt-in `line` mode, where the
caret's line and any multi-line block it touches are source and the surrounding lines stay drawn.
Both rules can therefore be true at once: live preview keeps an emphasis whole, while line preview
keeps a table or a block whole.

### 6.3 L5 — the application surface

The layers above are about one note. This one is about the workspace, and it is where most of
the *feeling* of Obsidian actually comes from: not a richer editor, but a document that is
connected to the things around it.

| Item | What Obsidian does | What it would be here | Needs |
| :--- | :--- | :--- | :--- |
| ~~**Outline that follows the caret**~~ | The Outline core plugin lists the note's headings and highlights where you are (R43) | Landed (`ADR-0060` as a tree beside the editor, `ADR-0069` as a pane that names itself, draws the document's nesting and keeps the marked row in sight). What is still not done is the other half of "folding with the document": folding is the editor's state and the outline knows only the text | `features/note-outline`, `features/org-editor` caret reporting |
| **Hover preview** | Page preview: hovering an internal link shows the target without navigating; `Ctrl`/`Cmd` while editing (R39) | A popover with the target's opening lines, opened from the reading surface and from the editor's own link widgets | Routing knows how to open a note already (`shared/lib/org/use-open-link.ts`); this needs a preview surface that renders a candidate without mounting a page |
| **Readable width and type** | "Readable line length", font size, and the reading surface's own spacing | Workspace settings for the measure of a line and the size of the text, applied to note reading, the timeline, and the editor — one setting, three surfaces, no per-page copies | `shared/lib/settings/` (the pattern exists), design tokens §5 |
| **Backlinks with their sentence** | Hovering or listing a backlink shows the line it came from | We list references and unlinked mentions already (`F-OE-009`); the missing half is the *context line* for each, which the index already walks | `packages/orgdown-index` `backlinks.ts`, `entities/journal-entry` |
| **Collapse and expand all** | Fold every heading, from the outline or the gutter | `features/org-editor/model/folding.ts` folds one subtree; a "fold all" command is a keymap entry over the same ranges | The folding state field (exists) |

`§3.1` of `docs/design/org-markup-rendering.md` says the same thing from the other direction: the
premium feel of these applications is mostly a typography budget, and colour is the cheapest part
of that list. The reading width and type row is therefore the cheapest row in this table and
should not be left until last.

### 6.4 L6 — one walk, three hosts

`packages/orgdown-export/src/html.ts` still parses the document its own way: its own emphasis
pattern, its own footnotes, captions, `#+NAME:` and inline labels. `ADR-0046` moved the grouping
into `orgdown-core` (`documentBlocks`) and the reading surface draws from it; the exporter has
not followed.

The convergence was two steps, and both have landed: the exporter's walk reads `documentBlocks`
(`ADR-0063`), and the code highlighter reaches it (`ADR-0064`) — the engine is now a package three
hosts share, and an exported note shows code the way the note does. This
layer is invisible until it is missing, and it is the one that keeps a shared or printed note
from being a slightly different document.

### 6.5 Order

1. ~~**L4** — small, visible, and it finishes a rule we already committed to.~~ Landed
   (`ADR-0053`).
2. ~~**L5 · the reading surface draws the document**~~ Landed (`ADR-0057`): headings by type,
   property drawers as metadata. What it deliberately left — `TODO`, `DEADLINE:`, `:tags:` —
   are values, and each deserves its own decision.
3. ~~**L5 · hover preview**~~ Landed (`ADR-0056`).
4. **L5 · readable width and type** — the cheapest "this looks like a real writing app" work
   available, and it is a setting rather than a rendering change.
5. ~~**L5 · outline beside the editor**~~ (`ADR-0060`), ~~**backlink context lines**~~
   (`ADR-0061`), ~~**fold all**~~ (`ADR-0062`). **L5 is complete.** The outline was then
   redrawn — nested as the document's tree, given a pane that names itself, and made to
   keep the caret's row in sight (`ADR-0069`) — because "a list indented by stars" was
   legible only while the document stayed shallow.
6. ~~**L6**~~ Landed (`ADR-0063`): `orgToHtml` iterates `documentBlocks` and asks
   `blockPanelOf`, so the exported page is built from the same answers as the screen.

### 6.6 What this program does not include

* **Themes and CSS snippets.** They are the other half of Obsidian's "looks good" story, and they
  are a different decision: our interface is drawn from design tokens
  (`packages/design-tokens`) and `docs/design-system.md` states the rules. A user-authored theme
  is a plugin-shaped question, and `ADR-0003` answers plugins as *the user's own program*, not as
  stylesheets loaded into our process.
* **A graph view.** Obsidian's graph is a view of the link index. We have the index
  (`F-OE-009`); whether a graph is worth drawing is a product question, not an alignment one.
* **Anything that moves the document out of the file.** `ADR-0002` and §3 above stand: no
  Markdown grammar, no block graph, no editing rendered HTML.
