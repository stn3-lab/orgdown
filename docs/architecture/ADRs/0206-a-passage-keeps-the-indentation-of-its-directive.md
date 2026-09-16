# ADR-0206: A Passage Keeps the Indentation of Its Directive

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0190` recorded as:
  "the **indentation** rule (`ind` in `ox.el`) is not implemented — the
  directive's own column is not carried into the passage")
* **Scope**: `packages/orgdown-core/src/org/include.ts` (`indentationOf`,
  `indentPreamble`, `selectPart`), `include.test.ts`,
  `include.org-parity.test.ts`, `scripts/include-indent-probe.mjs`;
  `ADR-0168`/`ADR-0190` (includes), `ADR-0195` (the passage is text)

## Context

`ADR-0190` measured Org's include parameters against Emacs and implemented the
ones that decide *what* a directive takes: `:lines`, `:minlevel` and the induced
level. It left one rule out and said so: Org's `ind`, which keeps the directive's
own indentation in the passage. The named gap was that "the directive's own
column is not carried into the passage".

So a note that quoted another one from inside a margin — three spaces in, the way
a person indents a quotation — came back flush left here and indented in Emacs.
Two documents that look the same in the file, and are not.

## Decision

### 1. The rule is Org's, and it is narrower than it sounds

Measured on Emacs 31.1 (`ox.el`'s `org-export--prepare-file-contents`, and its
own comment): a passage keeps the directive's indentation **until the first
headline**, and nothing after it. Two consequences that are easy to get wrong:

* a **whole file** included from an indented directive has its *preamble* — the
  keywords and prose above its first headline — indented, and its headlines and
  their bodies untouched;
* a passage taken **after** the first headline (`:lines "4-5"`, say) is all
  preamble, so all of it is indented.

Blank lines at the start and end of the passage are removed before the
indentation is added (Org does the same), so a prefixed line is a line of the
passage. Interior blank lines are prefixed as well, exactly as Org's loop does.

### 2. A footnote definition keeps column 0

Org exempts it, and the reason is not cosmetic: `[fn:x]` is a definition only at
the beginning of a line, so indenting it would turn a definition into prose.

### 3. The prefix is the whitespace as written

The passage is prefixed with the directive line's own leading whitespace. Org
computes the *column* (a tab counts as `tab-width` columns) and inserts that many
spaces; for the spaces this application writes, the two are the same. A tab in
front of a directive is the one case where they could differ, and it is named
below rather than papered over with a tab-stop conversion nobody asked for.

## Consequences

* A quotation written inside a margin arrives indented, in the reading surface,
  in the editor's preview, in every export that expands includes, and in the
  text the editor's own include widget draws — because they all read the same
  resolved passage (`ADR-0168`, `ADR-0173`).
* The rule is pinned to the program rather than to a description: three of the
  cases in `include.org-parity.test.ts` compare our passage's indentation with
  Emacs's, and they run wherever Emacs is installed.
* Nothing about a passage quoted from column 0 changes, which is every include in
  the shipped dataset and every existing test.

### Named, not hidden

* **A tab before the directive is counted as written, not as a column.** Org
  would insert `ind` spaces; this adds the tab. A workspace indented with tabs is
  a workspace whose other indentation rules already differ, and inventing a
  tab-stop conversion here would fix one of several.
* **This is indentation of the *passage*, not of the text under a headline.**
  Org's rule stops at the first headline and so does this; a nested section that
  wants its body indented is describing its own layout, not the include's.
* **Trailing blank-line trimming is still this application's, not Org's.** The
  passage's ends were already trimmed before this record (`ADR-0190`'s parity
  test drops blank lines for that reason); this record adds the indentation and
  does not revisit the trimming.

## Alternatives considered

* **Indent every line of the passage.** Rejected by measurement: Org stops at the
  first headline, and indenting a headline makes it something else.
* **Indent nothing, and say so in the docs.** Rejected: it is the difference
  between a quotation and a paragraph, it is cheap, and `ADR-0190` had already
  named it as a gap rather than a decision.
* **Convert the directive's indentation to `ind` spaces** (Org's own arithmetic).
  Rejected for now: it matters only for tab-indented directives, and it would put
  a tab-stop rule in the middle of a text transformation that otherwise copies
  what the author wrote.
* **Indent inside the reading surface only.** Rejected: the passage is text
  (`ADR-0195`), the surfaces already agree because they read one resolution, and
  a surface that indented for display would export something else.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — the lines above the first
  headline are indented (interior blank line included) and the headline is not;
  a passage quoted from column 0 is untouched; a footnote definition stays in
  column 0.
* `packages/orgdown-core/src/org/include.org-parity.test.ts` — three cases whose
  *indentation* is compared with Emacs 31.1: an indented directive above a whole
  file, an indented directive taking a passage after the first headline, and one
  taking a passage that starts at a headline.
* `node scripts/ui-probe.mjs scripts/include-indent-probe.mjs --seed demo` — the
  real application: a note quoting another from column 0 exports flush left, and
  the same quote from three spaces exports three spaces in — read back from the
  downloaded Markdown. **With the indentation removed the probe fails**
  ("引文缩进了 0 格，应该是 3").
* `pnpm verify` — the whole gate, which packages and checks the application.
