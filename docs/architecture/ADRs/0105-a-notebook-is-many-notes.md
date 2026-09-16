# ADR-0105: A Notebook Is Many Notes

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import` (`src/enex.ts`, `src/markdown.ts`'s `KeptLine.reason`);
  `apps/web` (`features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`); `F-DP-006` US1 AC5; `ADR-0079` (HTML and
  OPML are read conservatively), `ADR-0091` (a Word file is read by unpacking it),
  `ADR-0083` (a note is reached by its name)

## Context

`F-DP-006` AC5 asks for Evernote's `.enex` export, and it is the first import that breaks the
pipeline's oldest assumption. Markdown, HTML, OPML and Word are each **a** document: one file in,
one note out. An `.enex` is a **notebook** — XML with a `<note>` per note, its content in ENML
(Evernote's own HTML), its attachments base64 inside the same file.

Two things had to be decided rather than coded: what a file that holds many notes does to a plan
that lists notes, and what to do with attachments that are *inside* the file rather than beside it.

## Decision

### 1. A reader answers with a list, and the plan lists notes

`readAs` in the import planner now returns `readonly ImportedMarkdown[]` — one entry for every
other format, and one per `<note>` for an export. The per-note work that follows (resolving the
folder's media, naming the note, pushing a candidate) just moved inside a loop; **the plan was
always a list of notes**, and this is the format that made the difference visible.

One naming rule comes with it: a note inside a notebook is **not** named after the file. The
notebook's name is the file's, and the note's own title is the note's; only a single-document format
falls back to its file name (`ADR-0083`'s habit of calling a thing what its author called it).

### 2. ENML goes through the HTML reader, with two of its habits corrected

`htmlToOrg` (`ADR-0079`) converts the content, so a list, a table or a link arrives the way it does
from any other HTML. Two corrections live in the ENEX reader, because they are facts about this
format rather than about HTML:

* **the CDATA wrapper comes off first.** Evernote wraps `<content>` in `<![CDATA[…]]>`; a lazy match
  that treats the terminator as optional leaves `]]>` in the note — the first version did, and the
  test caught the exact byte that would have ended up in somebody's file;
* **the first `<h1>` is a heading, not the title.** The HTML reader takes a page's first `<h1>` as
  the document's title, which is right for an exported page and wrong here: an ENML note carries
  its own `<title>`. The stolen heading goes back into the body, and only a note Evernote left
  untitled is named by its first `<h1>`.

### 3. Tags and dates are read, and only one of them is written

`readEnex` reports each note's `<tag>`s and its `<created>` as data for a caller that wants them.
Neither is written into the note: this application's notes do not carry their own dates, and
inventing a property here would put a field in the file that nothing else reads.

### 4. An attachment inside the export is reported, not extracted

A `<resource>` — a picture or a PDF, base64 inside the XML — keeps the same treatment a Word file's
pictures get (`ADR-0091`): `KeptLine.reason` is `packed`, the file name travels as the line, and the
plan says 「N 处图片或嵌入对象在文档包里，这次没有取出来」. Extracting it means writing files beside
the note, and the pipeline copies files the user's disk handed it; a part inside somebody's export
is not one of those. This is named as the next step rather than half-built.

## Consequences

* Evernote users have a door: a notebook exports to Org notes, one per note, with their text,
  headings, lists and links intact, and a plan that says what it read before anything is written.
* The pipeline is now honest about its own shape: a source is a *file*, a plan is a *list of notes*,
  and the two are not the same — which is also what a future Notion export (AC6, a zip of Markdown)
  will need.
* Measured in the running application with a real `.enex` written to disk
  (`docs/guides/ui-probes.md`, the `demo` dataset): the dialog planned 「会新建 2 篇笔记」 from the
  one file, named each note's source, reported the picture as 「1 处图片或嵌入对象在文档包里，这次
  没有取出来」, and both notes arrived — the imported body reads 「今天想到的」 as a heading, the
  paragraph, and the list.
* **Still open, and named**: extracting `<resource>` attachments into `journal/attachments/` and
  rewriting the note to point at them; writing tags onto the note (as `:tag:` or `#tag`); keeping
  Evernote's created/updated as note metadata (which needs the decision this ADR deliberately did
  not take); and Notion (AC6).
* `pnpm verify` remains the gate.

## Alternatives considered

* **One note per file, with the notebook pasted inside it.** A notebook is not a note, and the
  result would be one enormous note whose every heading came from somebody else's structure.
* **A second import path for "notebooks".** Two plans, two previews and two write paths for one
  question ("what will this make"), when the plan was already a list.
* **A dependency that parses XML properly.** The reader here is a handful of element patterns and
  the HTML tokenizer the application already owns; the repository keeps its dependency list short
  on purpose, and an export is a shape, not a schema to validate.
* **Keep the stolen `<h1>` as the title and drop Evernote's `<title>`.** The note would be named
  after something inside it rather than what its author called it, and a note whose first heading
  was decorative would be named after decoration.
* **Report the resource count only.** The plan says *how many*; naming *which* is what lets a
  reader recognise that the picture they cared about is the one not coming.

## Compliance

* `packages/orgdown-import/src/enex.test.ts` — every note in one export, in document order; ENML
  converted through the HTML reader (heading, emphasis, list); tags and the created date read; a
  resource reported as `packed` with its own file name; entities decoded in a title; a file that is
  not an export answering with nothing; a note with no content read as an empty note rather than as
  XML.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — one `.enex` source plans **two**
  notes, and the second one's kept list carries the picture it could not extract.
* Measured live: the probe above, with the screenshot of the plan and of the imported note.
* `pnpm verify` — the whole gate.
