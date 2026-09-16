# ADR-0013: Structural Editing Reads Our Own Parser

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-003` (editing), `F-OE-004` (folding); refines ADR-0006

## Context

ADR-0006 chose Lezer as the editor's parsing stack and said that "highlighting,
folding, indentation and structural navigation are declared against Lezer
syntax-tree nodes through `syntaxHighlighting`, `foldNodeProp` and
`indentNodeProp`". Step 1 — the tokenizer behind highlighting — shipped that way
for highlighting. The tree itself is step 2, and no Org Lezer grammar exists
yet.

Since then the editor grew structural behaviour anyway: Enter continues a list,
Tab indents (and now aligns a table), and headings fold. All of it is answered
by `@orgdown/orgdown-core`, which already parses the document's structure:
`parseOrgDocument` reports every heading's level, `bodyStart` and `subtreeEnd`.

Folding was implemented as a CodeMirror `foldService` that asks that parser where
a heading's subtree ends. That is a deviation from ADR-0006's sentence about
`foldNodeProp`, and a deviation from a written decision is what this record
exists for.

## Decision

**Editor behaviour that our own parser already answers is implemented against
`@orgdown/orgdown-core`, exposed to CodeMirror through its generic extension
points. There is no second grammar.**

* Folding: a `foldService` that returns a heading's subtree range, computed from
  `parseOrgDocument`. Not `foldNodeProp`, because there is no tree to attach it
  to.
* Tables: Tab aligns and moves between cells, computed by `org/tables.ts`.
* Lists and blocks: Enter, indent, outdent and move come from `org/edit.ts`.

The rule that keeps this from becoming a second definition of Org:

1. **One authority.** What a heading is, where a subtree ends, what a table row
   is, where a list continues — all of it is decided in
   `packages/orgdown-core`, and the editor asks rather than re-deriving.
2. **No second parser in the editor.** The editor may hold CodeMirror state
   (folds, selection, undo), but it may not answer a question about Org's
   structure on its own.
3. **Generic extension points only.** `foldService`, `keymap` and
   `EditorView.decorations` are CodeMirror's documented seams; anything that
   requires a syntax tree waits for the tree.

ADR-0006 is not repealed: highlighting stays on the tokenizer, and a Lezer Org
grammar is still the plan for step 2. When it arrives, folding and indentation
*may* move to `foldNodeProp` and `indentNodeProp` — but the behaviour must not
change, and the grammar is expected to agree with `parseOrgDocument`, which is
the thing the corpus tests.

## Consequences

### Positive

* Folding, table alignment and list continuation work today, without waiting for
  a grammar that does not exist.
* Org's structure has exactly one definition, shared with the exporter, the task
  list, the link graph and the query engine. A fold that disagreed with the
  export would be a bug nobody could explain.
* Each of these is a pure function, so the corpus — 349 real Org files — is the
  test fixture rather than the editor being the only place the behaviour exists.

### Negative

* The fold service parses the document on demand. Entries and notes are small,
  and a fold query happens when the user asks, so this is paid rarely; a syntax
  tree would make it incremental.
* Two structural systems will coexist during the migration to Lezer step 2, and
  the migration has to keep the parser as the reference rather than trusting the
  grammar by default.
* Nothing about the *tokenizer's* limits is fixed by this: emphasis and
  nested structures are still the tokenizer's known gaps.

## Alternatives considered

* **Wait for the Lezer grammar.** Rejected: it would hold folding and table
  editing behind an unbounded piece of work, and the parser already has the
  answer.
* **A second, editor-only Org parser.** Rejected outright: two parsers disagree,
  and a fold that does not match the export is a defect the user cannot
  diagnose.
* **Aim folding at the tokenizer's line tokens.** Rejected: tokens are per line
  and say nothing about subtrees, so this would be a worse parser wearing a
  different name.

## Compliance

* No editor feature may answer a structural question without
  `@orgdown/orgdown-core`.
* Folding must refuse to fold a heading with no subtree, so a marker never
  promises hidden text that does not exist.
* Keybindings are declared in the editor's one keymap, including the folding
  keys it takes from CodeMirror.
