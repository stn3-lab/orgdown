# ADR-0349: The Free Editor Reads and Writes Org Only

* **Status**: Accepted
* **Date**: 2026-11-18
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/features/org-editor/`, the planned standalone editor
  entry under `apps/web/src/editions/editor/`
* **Note (Wave 1B)**: the one-way Markdown migrator (`packages/orgdown-import`)
  and the Markdown exporter (`packages/orgdown-export`) named in the original
  scope were deleted with the rest of the import/export pipeline. The decision
  itself is unchanged: the editor reads and writes Org only.

## Context

The free release is a standalone, file-first Org editor: open one file or a
folder, edit it, save it. Unlike the second-brain workspace, it has no journal,
library, task engine or index that could make the format choice on its behalf,
so the question "should it also edit Markdown?" appears directly at the file
boundary.

Markdown and Org share a document vocabulary — headings, lists, tables, links,
code and pictures — but not their syntax or their semantics. The editor's value
sits in Org-specific parsing and presentation: `tokenizeOrgLine`, `live-preview`,
`org-structure`, folding, table alignment and the widget set. The Markdown code that
existed here was a one-way migrator and an exporter, not an editing dialect;
both were removed in Wave 1B.

Adding Markdown as a native format would duplicate the tokenizer, folding rules,
link resolution, editing commands and metadata handling. It would also create a
second, weaker promise for the later paid index: tasks, backlinks and the agenda
are Org semantics, and a Markdown document would either need a parallel semantic
model or remain a second-class document.

## Decision

### 1. Org is the only native document format in the free editor

Only `.org` files are opened as documents. The file tree, tabs, outline, save,
export and recovery all speak one format. A file with another extension is not
presented as an editable document.

### 2. Markdown crosses the boundary, not the editor

Markdown enters only as an explicit one-way import through the existing
migrator; the source file is kept and the result is written as Org. Markdown
leaves only through export. Neither path makes a `.md` file an editable
document or part of the workspace index.

### 3. No unified document AST

The editor may keep a dialect seam at the extension boundary — a path-to-dialect
decision, an extension factory, and outline and serialization adapters — but v1
has one implementation. A common Org/Markdown AST is explicitly out of scope: it
is a different project, the scope Pandoc takes on, and building it with only one
implementation would be premature abstraction.

### 4. A second dialect needs its own record

Supporting Markdown as an editable format later is a new decision, not an
extension of this one. It must settle, in a new ADR, the supported subset, the
treatment of unsupported constructs, whether the paid index promises anything
for Markdown documents, and the doubled maintenance cost.

## Consequences

### Positive

* One syntax surface, one editor test suite and one set of editing commands.
* The free v1 ships sooner and can be honest about its niche: the best Org
  editor that does not require Emacs.
* Org semantics remain the single definition of tasks, links and index, so the
  later paid edition inherits one model rather than two.
* Markdown users get a migration path instead of a half-supported second mode.

### Negative

* A folder containing both `.org` and `.md` shows only part of its content as
  documents.
* Users who want a Markdown editor are not served and may leave.
* The dialect seam is only partly prepared; if evidence later demands Markdown,
  that work still has to be done then.

## Alternatives considered

* **Native Markdown from v1**: rejected. The shared display layer saves less
  than it appears to, and every future feature would need two answers.
* **Markdown as read-only preview**: rejected for v1. It adds a renderer and a
  second set of link rules without serving editing.
* **Markdown source view with highlighting only**: not rejected on principle,
  but deferred. It could be added later without changing this record; it must be
  labelled as source editing and must not promise paid features.
* **Convert on open and convert on save**: rejected. Round-tripping somebody's
  Markdown silently is a data-safety decision the user did not make.

## Compliance

* The editor entry opens and saves `.org` paths only; the file tree filters by
  extension.
* Import produces a new `.org` file and leaves its source untouched; export
  writes Markdown or HTML.
* Tests pin that a `.md` path is not published as a document and that import
  does not overwrite its source.
* A future Markdown dialect requires a new ADR before the editor gains a second
  parser.
