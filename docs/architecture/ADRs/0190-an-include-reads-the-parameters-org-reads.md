# ADR-0190: An Include Reads the Parameters Org Reads

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C7`/`F-OE-006` tails, and a
  defect the measuring found)
* **Scope**: `packages/orgdown-core/src/org/include.ts` (`:lines`, `:minlevel`,
  the induced level, refusals), `org/include.org-parity.test.ts` (new),
  `apps/web/src/features/org-editor/{model/editor-extensions.ts,ui/include-widget.ts}`,
  `shared/components/{DocumentText,IncludedText}.tsx`,
  `features/journal-export/{model/export-document.ts,components/ExportPreviewDialog.tsx}`,
  `pages/NotePage.tsx`, `scripts/include-level-probe.mjs` (new);
  `ADR-0168`/`ADR-0169`/`ADR-0173` (the include feature), `ADR-0156` (the export
  preview), `ADR-0002` (one reader per fact)

## Context

`ADR-0168` gave `#+INCLUDE:` four guards and one half of Org's parameter set:
`::* 一节`, `:lines "12-20"`, `:only-contents t`. Org has more, and the two the
manual names — `:minlevel` and the level a file is brought in at — were ignored:
the file's headings arrived at their own levels wherever the directive was
written.

Emacs is installed on this machine, so the question "what does Org do" did not
have to be answered from memory. Every rule below was **measured** against GNU
Emacs 31.1 (Org 9.8.7), and the measurements are what the code now copies:

* `#+INCLUDE: "f" :lines "3-5"` keeps lines **3 and 4** — Org narrows from the
  start of line 3 to the start of line 5 (`ox.el`, `org-export--prepare-file-contents`),
  so the range is half-open. The application had been taking both ends, one line
  more than Emacs.
* `:lines "7-"` and `:lines "-7"` are read (empty halves mean "from the top" and
  "to the end"); `:lines "7"` is **not** — Org's own regexp requires the dash,
  and the value instead becomes a **block name**, so the directive expands to the
  whole file inside `#+BEGIN_7`.
* `:minlevel 3` moves every headline by `minlevel - min(levels)`, so the
  *smallest* heading of the quoted file becomes level 3. Nothing else moves: the
  content of a section is never re-indented.
* An include written **under a headline** brings its file in at that headline's
  **child level** (measured: a level-1 heading quoted under a level-1 heading
  arrives as level 2). At the top of a document the level is 1, which is why the
  rule is invisible until somebody quotes a file from inside a section.
* `:maxlevel`, `:start` and `:end` — three parameters this register had listed as
  "not done" — **do not exist** in Org. `:maxlevel 2` changes nothing, and
  `:start "x"` leaves the value to be read as a block name
  (`#+BEGIN_x`). The register was wrong, and is corrected.

Measuring also found a **defect in this application**: the export *download* read
every include before writing (`ADR-0169`), and the export **preview** did not, so
a note with a quoted passage was previewed as the directive and written as the
passage — the one claim the dialog makes ("this is the file itself", `ADR-0156`)
was false for exactly the documents whose content is hardest to predict.

## Decision

### 1. `:lines` is Org's range, half-open, with the forms Org reads

`lines: { from, to | null }`, where the kept lines are `[from, to)` and `null`
means "to the end of the file". `"a-b"`, `"a-"` and `"-b"` are read; a range
whose end is past the file ends at the file (`forward-line` stops there); an
empty range is refused with a sentence that explains the rule rather than
returning nothing silently.

### 2. A spelling Org would not read is refused, not guessed at

`:lines "7"` and an unquoted `:lines 7-9` are **not** line ranges in Org. Rather
than invent "they meant line 7" (this application's own reading until now), the
directive is left as written and the reader is told which spelling works
(`:lines "7-"`). Same stance for `:env`, `:block`, `:coding` and `:args`: they
change the shape of what is spliced in, and for `:env` the reference
implementation's own output in the measured version is a block named `nil`, so
there is no rule worth copying.

The refusals live on the directive (`refusals`), so a surface that draws the
directive without expanding it can still say why it did not.

### 3. The level: `:minlevel`, or the level the directive sits at

**`shiftHeadlineLevels(text, level)`** moves every headline of the taken text by
`level - min(levels)` and touches nothing else. `level` is
`directive.minlevel ?? inducedLevel`, and `inducedLevel` is the child level of
the headline the directive is written under (`splitDocument` computes it per
slice; `inducedIncludeLevel` answers the same question for a caller holding one
line, which the editor's widget is). The shift is applied **last**, after
narrowing, which is what makes `::* 一节 :only-contents t` return its children at
the top level — exactly as Org does.

### 4. Both export paths take the same step

`resolveExportBody(doc, read)` is one function: the **download** uses it, and so
does the **preview** (which reads the workspace, resolves, and renders the
resolved document). The preview's promise is that it *is* the export, and the way
that promise breaks is a preview that takes one fewer step.

### 5. The rules are pinned to the real tool

`org/include.org-parity.test.ts` runs **Emacs** over one document per rule and
compares Org's expansion with ours, projected to what the two have to agree
about (which headings survive, at which level, and which body lines). Emacs is
not a dependency of this repository, so the file skips itself when `emacs` is not
on `PATH`; on a machine that has one, the compatibility claim is executed rather
than asserted.

## Consequences

* **Measured**: nine parity cases pass against Emacs 31.1 (Org 9.8.7) — the whole
  file, `:lines "3-5"`, `"4-"`, `"-4"`, `"4-9"`, `:minlevel 2`, a subtree's
  contents, an include under a headline, and one with `:minlevel 1` overriding
  the position.
* **Measured in the running application**
  (`scripts/include-level-probe.mjs`, the demo workspace): an entry that writes
  `* 引文按位置` above `#+INCLUDE: "notes/间隔重复.org"` exports as
  `# 引文按位置` … `## 为什么有效` — one level deeper — and the same entry with
  `:minlevel 3` exports the passage at `### 为什么有效`, the level the parameter
  names.
* **Falsified the other way**: with the level rule removed (level forced to 1),
  four core tests fail — two of them the Emacs parity cases — and the browser
  probe fails on the same sentence.
* **Two behaviour changes for existing workspaces**: `:lines "a-b"` now keeps one
  line fewer (Org's range), and a dash-less `:lines` is refused instead of being
  read as "from that line on". Both are the point of the record; both are said in
  the reader's own sentence rather than silently.
* **A defect fixed on the way**: the export preview now expands includes like the
  download does, with a test that a quoted passage appears in the preview and the
  directive does not.
* **Named, not hidden**: the register's `:maxlevel`/`:start`/`:end` were a
  mistake and are removed rather than implemented; `:env`/`:block`/`:coding`/`:args`
  are refused by name; the **indentation** rule (`ind` in `ox.el`, which indents
  an included file's non-headline lines to the directive's column) is not
  implemented — the directive's own column is not carried into the passage; and
  `#+INCLUDE:` inside a **source block** is still read as a directive, because
  this application's splitter works line by line (`ADR-0168`'s scope).

## Alternatives considered

* **Copy `:lines "7"` as Org behaves** (whole file inside `#+BEGIN_7`). Rejected:
  that is a misparse, not a rule, and copying it would make the same confusing
  thing happen in two programs.
* **Keep our reading of a lone number** ("from this line on"). Rejected: it is a
  guess, and a silent one — the document the user sees in Emacs and the document
  here would differ with nothing on screen to say so.
* **Implement `:env`/`:block` from the manual's intent.** Rejected: the measured
  behaviour of the version at hand is a block called `nil`, so "the manual's
  intent" is not something this record can verify; refusing by name is honest and
  leaves the door open.
* **Compute the induced level in each surface.** Rejected: it is one rule
  (`inducedIncludeLevel`), and the surfaces that reimplement "which headline is
  above me" are the ones that get it wrong at the edges.
* **Leave the preview alone and say so in the dialog.** Rejected: the dialog
  already promises the file itself; a disclaimer would keep the promise false and
  add words.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — the parameter forms, the
  half-open range, the file-vs-body line numbering, the induced level, and
  `:minlevel` explicit and implied.
* `packages/orgdown-core/src/org/include.org-parity.test.ts` — the same rules,
  against **Emacs** (skipped when it is not installed).
* `apps/web/src/features/journal-export/components/ExportPreviewDialog.test.tsx` —
  the preview shows the passage, not the directive.
* `node scripts/ui-probe.mjs scripts/include-level-probe.mjs --seed demo` — the
  measurement in Consequences.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
