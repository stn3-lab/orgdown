# ADR-0006: Editor Parsing Stack — Lezer First, Tree-sitter Deferred

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core`, `apps/web`
* **Related**: ADR-0002 (the editor buffer is the authoritative text)

## Context

The editing engine is built on CodeMirror 6. Its language features — syntax
highlighting, folding (`F-OE-004`), indentation and structural navigation
(`F-OE-003`) — are declared against Lezer syntax-tree nodes through
`syntaxHighlighting`, `foldNodeProp` and `indentNodeProp`.

There is no maintained Lezer grammar for Org Mode: the official grammar set
covers C++, CSS, Clojure, HTML, Java, JavaScript, Julia, JSON, Markdown, PHP,
Python, Rust, Sass, XML and YAML, but not Org. A tree-sitter grammar does exist
([`milisims/tree-sitter-org`](https://github.com/milisims/tree-sitter-org)), and
its own description is deliberately scoped: *"It is not meant to implement
emacs' orgmode parser, but to implement a grammar that can usefully parse org
files."*

So the question is whether to author a Lezer grammar or to run tree-sitter in
WebAssembly alongside CodeMirror.

## Decision

**Use Lezer as the editor's parsing stack. Do not run tree-sitter in the web
client.**

### 1. Lezer is the only parser CodeMirror's features are wired to

Lezer is explicitly a re-implementation of tree-sitter's ideas for CodeMirror.
Its author introduced it as: *"And then I saw tree-sitter, and was
enlightened… Tree-sitter ingeniously abuses GLR parsing… Lezer copies this
approach."* It provides the same incremental, error-tolerant parsing in
zero-dependency JavaScript, and CodeMirror's declarative folding and indentation
properties are defined over its tree.

Running tree-sitter would make it a parallel parser whose ranges must be mapped
to decorations by hand. Folding and indentation would no longer be declarative
and would have to be reimplemented against the second tree — paying for the same
structural information twice.

### 2. WebAssembly is the wrong shape for a per-keystroke dependency

A tree-sitter grammar requires `tree-sitter-cli` and emscripten to build a
`.wasm` artefact that must be shipped and kept in step with the grammar.
Initialisation is asynchronous, so the parser belongs in a worker, while many
CodeMirror language features expect synchronous access to the tree. Against the
non-functional targets in the PRD (cold start under 3 s, a 10,000-block document
open in under 1 s, 60 FPS interaction) this is a poor trade for a predominantly
line-oriented format.

### 3. Org's structure is line-oriented, so a scoped grammar is tractable

Headlines, property drawers, `#+` keywords, `#+BEGIN_`/`#+END_` blocks and lists
are all decided per line; only inline markup needs intra-line parsing. Full
fidelity is what is hard, and `F-OE-003` AC10 already requires graceful
degradation for unsupported constructs. The target is therefore a *structural*
Org grammar, not a reimplementation of Emacs' `org-element`.

### 4. Staged delivery

1. Ship the editor with highlighting produced from `packages/orgdown-core`'s
   existing line tokenizer mapped to CodeMirror decorations. No grammar needed.
   **Shipped**: `features/org-editor` highlights only the visible ranges through
   `collectTokenRanges`, and indentation and block moves reuse the same pure
   helpers the rest of the application uses.
2. Replace that with a Lezer grammar wrapped in a CodeMirror language package,
   gaining folding and indentation from the same grammar.
3. Only revisit if step 2 proves infeasible.

Step 1 validates what is actually risky — document buffer, debounced writes,
atomic replace, save state — while the parser remains a swappable plug-in.

### 5. Tree-sitter is reserved for non-JavaScript consumers

The platform roadmap includes Rust and Go workers. If one of those needs to parse
Org, tree-sitter is the natural choice, and `tree-sitter-org` is the candidate.
That decision belongs to that work, not to the web editor.

## Consequences

* One grammar investment in Lezer yields highlighting, folding and indentation.
* Parsing runs in the test environment as plain JavaScript, so the round-trip
  contract from ADR-0002 stays directly testable in Vitest.
* No WebAssembly toolchain, artefacts or worker lifecycle to maintain in Stage 1
  and Stage 2.
* `packages/orgdown-core` stays framework-free and portable to Node, which the
  future API and CLI need.
* Org features that only a full-fidelity parser could provide (tables,
  `org-element`-level semantics) are out of scope until a grammar exists; the
  editor falls back to showing the source text.

## Alternatives considered

* **Run `tree-sitter-org` in WebAssembly.** Rejected for now: it costs a build
  toolchain, an asynchronous worker boundary and hand-written folding and
  indentation, in exchange for reusing a grammar whose scope is broader than
  what Stage 1–2 need. Retained as the primary fallback if the Lezer grammar
  proves infeasible.
* **Adopt a non-CodeMirror editor with native tree-sitter support.** Rejected:
  it discards the CodeMirror 6 decision for a problem that Lezer solves, and
  most alternatives are contenteditable-based outliners with their own
  fidelity trade-offs.
* **Regex highlighting only, permanently.** Rejected as a destination: it
  cannot provide folding or indentation, both of which are explicit feature
  requirements.

## Compliance

* The web app must not add a tree-sitter or WebAssembly dependency without
  superseding this record.
* `packages/orgdown-core` must remain free of DOM and CodeMirror imports, so the
  grammar and parsers stay reusable outside the editor.
