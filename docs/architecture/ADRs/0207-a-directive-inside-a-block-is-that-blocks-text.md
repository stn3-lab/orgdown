# ADR-0207: A Directive Inside a Block Is That Block's Text

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0168` recorded in its own
  scope note: "this splitter works line by line", which is also why an
  `#+INCLUDE:` inside a source block was read)
* **Scope**: `packages/orgdown-core/src/org/structure.ts` (`isVerbatimBlock`),
  `packages/orgdown-core/src/org/include.ts` (`splitDocument`),
  `include.test.ts`, `include.org-parity.test.ts`,
  `scripts/include-verbatim-probe.mjs`; `ADR-0168`/`ADR-0190`/`ADR-0206`
  (includes), `ADR-0064` (code is drawn as code)

## Context

`#+INCLUDE:` is found by scanning the document line by line (`ADR-0168`), and
that scan had no idea what it was looking at. So a line that *looks* like a
directive was expanded wherever it stood — including inside a source block:

```org
#+BEGIN_SRC org
#+INCLUDE: "notes/间隔重复.org"
#+END_SRC
```

The example is not contrived. A note that *teaches* Org — the syntax, a template,
a document about includes — writes the directive inside a code block precisely
because it should arrive as text, and this application spliced the other note's
body into the middle of the example. The export was then a document about
includes with a note quoted inside its own example.

Org does not do this. Its expander asks, for each keyword-looking line, whether
the element at that point **is a keyword**, and inside the blocks whose contents
nobody parses the answer is no. Measured on Emacs 31.1:

| Written in | Org 31.1 |
| :--- | :--- |
| `#+BEGIN_SRC` | copied, not expanded |
| `#+BEGIN_EXAMPLE` | copied, not expanded |
| `#+BEGIN_EXPORT` | copied, not expanded |
| `#+BEGIN_VERSE` | copied, not expanded |
| `#+BEGIN_QUOTE` | **expanded** |
| `:LOGBOOK:` drawer | **expanded** |

## Decision

### 1. One list, in core, of what is copied rather than read

`isVerbatimBlock(name)` answers for the four names above. It is a list rather
than a rule because that is what Org's parser has: four block types whose bodies
are text to copy, and everything else in a document is Org that may contain a
directive.

### 2. The line scan tracks the block it is in

`splitDocument` keeps the verbatim block it is inside, opens it at its
`#+BEGIN_…` and closes it at the matching `#+END_…` — or at the end of the file
when there was never a closing line, which is the same reading
{@link documentBlocks} has. A directive-looking line inside is part of the text
run, so the reading surface, the editor's widget and every export see it as code
in the same breath.

Nothing else moves: a directive in a quote, in a drawer, in the middle of prose
or under a headline is read exactly as before (`ADR-0190`, `ADR-0206`).

## Consequences

* A document that *shows* an include now shows it, and a document that *uses* one
  still uses it. Before this record those were the same document as far as the
  reader was concerned.
* The rule is pinned to a program: four parity cases compare the expansion with
  Emacs 31.1 (`src`, `example`, `verse` and `quote`), because "skip blocks" and
  "skip the right blocks" are different rules and only the second one is Org's.
* Nothing about a document with no verbatim block changes, which is every
  document in the shipped dataset.

### Named, not hidden

* **An unclosed block runs to the end of the file.** A `#+BEGIN_SRC` with no
  `#+END_SRC` is not a block that stops being one halfway down; the same reading
  `documentBlocks` and the renderers already use, and it is what Org's parser
  does with an unterminated block.
* **Only those four names.** A block this application does not know
  (`#+BEGIN_NOTE`, an extension) keeps its contents readable as Org, which is the
  conservative direction: refusing to expand in a block nobody agreed about would
  hide a request the author wrote.
* **A directive inside a *comment* (`#+BEGIN_COMMENT`) still expands**, and that
  is a separate question (`org-in-commented-heading-p` covers commented
  *headlines*; a `COMMENT` block is a block like any other here). Named so that a
  reader of this record does not assume it was measured as one of the four.
* **Nothing about the editor's own widget changes.** It asks `splitDocument` for
  the line it draws, so a directive inside a code block is no longer drawn as a
  passage there either — the same fix, one layer up.

## Alternatives considered

* **Skip every block.** Rejected by measurement: Org expands inside a quote and a
  drawer, and a rule that dropped those would hide a request the author wrote —
  the failure mode this whole module exists to prevent.
* **Parse the document properly instead of scanning lines.** Rejected for now:
  the splitter is deliberately line-based (`ADR-0168`) so that surfaces which
  cannot parse still find directives, and the block state it needs now is four
  names wide.
* **Escape the directive inside a code block on export only.** Rejected: the
  reading surface and the editor's widget showed the spliced text too, and a
  document is one text read several ways (`ADR-0002`).
* **Leave it and document it.** Rejected: this is a document about Org that this
  application silently rewrote, which is the class of defect the include guards
  were built for.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — the line stays the text for
  all four block kinds and nothing is read; the same line inside a quote and
  inside a drawer is still a request; an unclosed verbatim block runs to the end
  (**removing the block tracking fails five of these**).
* `packages/orgdown-core/src/org/include.org-parity.test.ts` — four cases
  compared with Emacs 31.1, one per block kind, including the quote that must
  still expand.
* `node scripts/ui-probe.mjs scripts/include-verbatim-probe.mjs --seed demo` —
  the real application: an entry whose source block holds the directive, and a
  control entry whose directive is at top level, exported as Markdown. The first
  keeps the directive line and contains none of the quoted note; the second
  contains it. **With the block tracking removed the probe fails** ("代码块里的
  那一行没有原样留在导出里").
* `pnpm verify` — the whole gate, which packages and checks the application.
