# ADR-0052: Code Is Drawn As The Language It Names

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/lib/org/{code-languages,code-highlight,use-code-highlights}.ts`,
  `shared/components/{OrgCode,OrgText}.tsx`, `features/org-editor/model/{code-highlight,editor-extensions}.ts`),
  `packages/design-tokens/src/tokens.css`, `docs/design-system.md`, `packages/orgdown-fixtures`
  (the demo note that shows it); `F-OE-003`; `ADR-0002`, `ADR-0044`, `ADR-0046`, `ADR-0048`;
  proposal: `docs/design/obsidian-alignment.md` (L3)

## Context

`ADR-0048` taught both surfaces to fold a block's markers into a `SRC · python` label. What
the label promised was that the reader knows what language the block holds; what the block
still did was draw that language in one colour. The reading surface wrote the contents into
`<pre><code>` and the editor drew them with the panel class and no grammar at all — a Python
function and a shopping list looked the same once the label said `SRC`.

Obsidian does not have this problem, and the reason is worth stating exactly, because it is
not the one people usually give: their editor is CodeMirror 6 (R27), and their fenced blocks
are highlighted by the grammar of the fence's language, loaded on demand through CodeMirror's
language descriptions (R42). Their colour comes from *parsing the code*, not from decorating
the file around it.

Our stack is already that stack (`ADR-0006`). The file stays Org (`ADR-0002`); a
`#+BEGIN_SRC` block names a language in exactly the place a fence does, and the names are
the same names.

## Decision

### 1. The block's argument is the language

`#+BEGIN_SRC python :results output` holds Python; a bare `#+BEGIN_SRC`, `#+BEGIN_EXAMPLE`
and `#+BEGIN_QUOTE` hold prose. The first word after `BEGIN_SRC` is looked up in a registry
of languages, matched **exactly** rather than fuzzily: `c` is a language, and a fuzzy match
would let a two-letter name mean whatever else happens to contain it.

### 2. One registry, loaded on demand

`shared/lib/org/code-languages.ts` lists what a block may name and how each language is
loaded, using CodeMirror's own `LanguageDescription` — the same mechanism, not a
reimplementation of it. Two families sit in the list and the difference is documented where
it matters:

* Lezer grammars (`@codemirror/lang-javascript`, `-python`, `-json`, `-html`, `-css`) — real
  incremental parsers;
* CodeMirror 5 stream modes from `@codemirror/legacy-modes`, wrapped in `StreamLanguage` —
  line-by-line tokenisers for the long tail (Shell, YAML, TOML, SQL, Dockerfile, Diff,
  C-like, Go, Rust, Ruby, Lua, R, PowerShell, Emacs Lisp, Scheme, Clojure).

Adding a language is adding one entry. Nothing else in the application knows the list exists,
and a workspace that never writes code never downloads a parser.

Emacs Lisp is drawn with the language set's Lisp mode, which was written for Common Lisp. That
is a real limitation, and it is written down rather than hidden: the most common block in an
Org file deserves colour, and a reader is entitled to know which grammar produced it.

### 3. One highlighter, two hosts

`shared/lib/org/code-highlight.ts` owns the mapping from grammar tags to classes
(`@lezer/highlight`'s `tagHighlighter`, R41), and returns spans — ranges over the code. The
reading surface turns spans into elements (`OrgCode`), the editor turns them into
`Decoration.mark`. Neither decides what a keyword looks like.

The vocabulary is deliberately smaller than what a grammar can emit: a grammar distinguishes
`bool`, `null` and `integer`, and a reader wants to see "a literal" three times.

### 4. Six colours, in the token file

`keyword`, `string`, `comment`, `number`, `function`, `type` — six roles, both appearances,
in `packages/design-tokens/src/tokens.css`, described in `docs/design-system.md` §3.
Punctuation, operators and metadata use the muted text the rest of the interface already
draws, and an invalid token uses the error colour: those are not new ideas and do not get new
tokens.

### 5. A block is drawn the same whatever the caret is doing

Markup is revealed by the caret (`ADR-0044`); a language is not. Whether the code is folded
behind a label, being typed into, or read in the reading surface, it is drawn in the language
it declares. There is nothing to reveal about `python`.

### 6. The text is the floor, not the fallback

Every path that cannot produce colour produces the characters instead:

* the first frame of any block is plain text — a grammar arrives from a chunk, and the text was
  always there;
* a block naming a language this build does not have is plain text;
* a grammar that fails to load is plain text, not an error;
* a block longer than 50,000 characters is plain text, because the grammar would otherwise be
  re-run on every keystroke and the colour stops helping anyone read at that size.

## Consequences

* `L3` of `docs/design/obsidian-alignment.md` is landed, on both surfaces, with the same
  grammar and the same classes.
* The editor needed a shape the reading surface did not: a state field holds the decorations
  (computed synchronously from grammars that are already here) and a view plugin asks for the
  ones that are not, dispatching one effect when they arrive. A block asked for once is not
  asked for again on every keystroke.
* The build gains one lazily loaded chunk per language. Sixteen registered languages is
  sixteen chunks nobody downloads until a block names one.
* Computed spans are cached (120 blocks, most recent kept), because the same block is parsed
  once for the editor and once for the reading surface, and a note full of code re-renders
  more often than it changes.
* The demo workspace gained a note with a block in it (`packages/orgdown-fixtures`): a feature
  nobody can see is a feature nobody can judge.
* The exporter (`packages/orgdown-export`) still writes plain code. That is `L6` of the
  alignment program — the same walk, a third host — and it is named rather than implied.

## Alternatives considered

* **highlight.js, Prism or Shiki.** One library for both surfaces, and Shiki's token stream
  would even give offsets. Rejected: it is a second engine beside CodeMirror's own, it
  duplicates what the editor already has for free, and Obsidian's editor does not work that
  way either. `docs/design/org-markup-rendering.md` made the same call for the same reason —
  one vocabulary, not two.
* **`@codemirror/language-data`.** Officially complete, and it is the package Obsidian's
  approach implies. Rejected as a dependency: it registers the full grammar set with names
  chosen for Markdown fences, and our blocks say `emacs-lisp`, `sh` and `c`. The registry here
  is the same mechanism with a vocabulary this product actually sees.
* **Nested parsing (`parseMixed`, R40).** The right answer when one language contains another
  — a Markdown block with a fenced code block inside it, HTML with a `<script>`. A block here
  holds exactly one language, so nesting buys nothing yet and would make the decorations
  depend on a wrapper parser. Recorded as the mechanism to reach for when that changes.
* **Highlighting only the reading surface.** The editor is where code is written, and a
  language that appears the moment you click away is worse than no language at all.

## Compliance

* `apps/web/src/shared/lib/org/code-highlight.test.ts` — the argument is read as a language
  (`python :results output`, `js`, `emacs-lisp`, `C++`, and `c` matched exactly, never
  fuzzily), spans stay inside the code and in order, neighbours with the same look are merged,
  a known language is remembered, an unknown one draws nothing, and a block past the size
  limit is left alone.
* `apps/web/src/shared/components/OrgCode.test.tsx` — a block with no language is its
  characters and nothing else; a block that names one gains its spans without losing a
  character.
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface draws a comment as
  a comment.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the editor draws `const` as a
  keyword and `"hi"` as a string, before and after the block's markers fold, with the document
  unchanged.
* `pnpm verify` — the whole gate, including the secret scan and the build.
