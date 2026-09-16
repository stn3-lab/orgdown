# ADR-0075: An Import Says What It Could Not Read

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import`, `apps/web` (`features/note-import/**`,
  `pages/NotesPage.tsx`, `entities/note/api/note-repository.ts`);
  `F-DP-006` US1 AC1/AC2/AC11; `ADR-0002`, `ADR-0016`, `ADR-0027`, `ADR-0044`;
  R58 (pandoc converts between Markdown, HTML, OPML and Emacs Org mode)

## Context

`F-DP-006` US1 is the first thing a second brain has to survive: somebody
already has notes, in Markdown, and wants to bring them here. Its acceptance
criteria ask for **at least four formats** (`.txt`, `.md`, `.html`, `.opml`,
AC1), a faithful conversion of "headings, lists, tables, code blocks, quotes,
images, links" into our blocks (AC2), resources imported alongside (AC9), and a
clear report when something fails (AC11).

Two things make the whole of that impossible in one step, and both are worth
saying before the decision:

**A Markdown implementation is a project.** CommonMark is a specification with a
reference test suite; "including common GFM extensions" is a second one. This
repository's rule is that a format has one implementation and it lives in
`packages/orgdown-core` (`ADR-0002`) — adding a half-grammar for a *foreign*
format would be the same mistake with a different name.

**The reference implementation of this exact conversion already exists and is
not ours.** Pandoc converts between Markdown, HTML, OPML and Emacs Org mode
(R58), including the parts nobody enjoys writing: nested inline markup,
reference links, footnotes, tables.

## Decision

### 1. A migrator, not a Markdown implementation

`packages/orgdown-import` (the package the module map had already reserved for
this) holds one line-based converter, and its header carries the mapping table:
ATX and Setext headings, `**bold**`/`_italic_`/`~~struck~~`/`` `code` `` (to
Org's `*`/`/`/`+`/`~`), fenced blocks, quotes, lists and tasks, links and images,
GFM tables, rules, footnotes, and YAML front matter (keys become `#+KEY:`
lines).

It is small on purpose, and **it reports what it did not understand**:
`markdownToOrg` returns `kept`, a list of the lines that are HTML and the images
whose files were not copied. That list is not decoration — it is the only reason
a converter this size can be honest (AC11).

### 2. The plan is shown before anything is written

Choosing files only *plans* the import: which note each file becomes, what the
conversion could not read, and which files were empty. The user presses 导入
after reading it. A migration that happens before it can be refused is a
migration somebody finds out about too late, and the preview is also where the
converter's limits stop being a footnote and become something a person can act
on.

### 3. Plain text is not converted

A `.txt` file was not written in Markdown. Its `**stars**` are stars. It comes in
verbatim, and the only thing decided for it is the title: whatever the file said,
otherwise **its own name** — a list of notes called 未命名 is a list nobody can
use.

### 4. One import, one step

`NoteRepository.createMany` writes the whole batch and records it as **one**
history step (`ADR-0016`): bringing twenty notes in is one decision, and taking
it back should not be twenty. Paths are claimed as they are used, so two files
with the same title become `note.org` and `note-2.org` — for an import, one file
quietly replacing another is a silent loss.

### 5. We do not shell out to pandoc

The alternative is real (R58), and it is how a user with pandoc and a hundred
files should do this today: `pandoc -f gfm -t org` writes the same kind of file
we do, and the workspace is a folder, so nothing stops them. We do not call it
ourselves, because the import's *preview* would then be a promise about somebody
else's program: a different pandoc version, a missing binary, or an option nobody
set would change what the user sees after they pressed the button.

## Consequences

* A new user can bring Markdown notes in, see exactly what they will become, and
  read what the conversion did not understand. The rest of `F-DP-006` (HTML,
  OPML, ENEX, DOCX, Notion, media files, background progress) is still open, and
  the report is the shape those will follow.
* The conversion of a *foreign* format lives in its own package, so the claim
  that core holds "one implementation of Org" stays true: core parses Org,
  `orgdown-import` reads somebody else's writing into it.
* Imports are ordinary notes in `notes/`: they are editable, linkable and
  exportable the moment they land, with no separate "imported" state.
* What is knowingly lost or kept in the wrong dialect, written down here rather
  than discovered later: a link's `"title"`, reference-style links, Markdown's
  escapes, every image's bytes (the link is kept, the file is not copied), and a
  front-matter *list*, which keeps its YAML brackets in the `#+KEY:` line because
  we do not parse YAML either.

## Alternatives considered

* **A full CommonMark + GFM parser.** The honest version of AC2, and a new
  project: this repository would own a specification it did not write, with a
  conformance suite it would have to keep passing.
* **Shell out to pandoc, like the agent bridge shells out to a CLI.** Rejected in
  §5: the same shape works for an agent because the *agent's* answer is data we
  check; here the third-party program would be producing the user's files, and
  the preview would be a promise we cannot keep.
* **Import into `.orgdown/` as a staging area, and let the user move notes
  themselves.** Rejected: a note that is not in `notes/` is not a note — it has
  no link graph, no search, no place in the list.
* **Import into the journal as one entry per file (which is what dropping files
  on the timeline already does).** Rejected as the default for a *migration*: an
  entry is a moment in a day, and somebody's reading notes are not a moment.
* **A folder picker that walks a whole vault.** The obvious next step (a vault is
  hundreds of files), and it needs a progress report and a per-file failure list
  — that is `AC9`/`AC10`'s work, and this record leaves it open rather than
  half-doing it.

## Compliance

* `packages/orgdown-import/src/markdown.test.ts` — every row of the mapping
  table: the promoted first heading, ATX and Setext headings, the four emphasis
  mappings with a code span left alone, links, an image reported as not copied, a
  fenced block whose contents are untouched, quotes, lists and tasks and ordered
  items, a table's rule row, a rule that is not mistaken for a heading, a
  footnote, front matter, an HTML line kept and reported, and prose that is left
  exactly as it was.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — the title from
  the file's own name when it has none, a `.txt` file not converted, an empty
  file skipped and named, the report's own wording, and a stem with an extension
  in the middle of its name.
* `apps/web/src/entities/note/api/note-repository.test.ts` — a batch is one
  history step, two notes with one title do not overwrite each other, and undoing
  the step removes all of them.
* `apps/web/src/pages/NotesPage.test.tsx` — the plan is shown and **nothing is
  written** before 导入; the file that lands is `#+TITLE:` plus converted Org;
  what could not be read is named; an empty file is skipped by name.
* `pnpm verify` — the whole gate, which now includes the new package.
