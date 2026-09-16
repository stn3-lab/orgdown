# ADR-0107: A Notion Export Is a Zip of Pages

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import` (`src/notion.ts`, `src/markdown.ts`'s `KeptLine.reason`);
  `apps/web` (`features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`); `F-DP-006` US1 AC6; `ADR-0075` (Markdown
  becomes Org), `ADR-0077` (media is copied and links are rewritten), `ADR-0091` (a zip is read
  through its central directory), `ADR-0106` (a reader may bring its own files)

## Context

`F-DP-006` AC6 asks for Notion, and it is the last planned import. What Notion's "Markdown & CSV"
export produces is a **zip**: one `<Page> <id>.md` per page at the root, a folder of the same name
holding that page's files and its sub-pages, and one `.csv` per database view.

Both halves of the work already existed by the time this was written: the zip reader (`ADR-0091`)
and the seam that lets a reader hand back files of its own (`ADR-0106`, written the day before for
Evernote). What was left was the shape of a Notion export and three details of its own.

## Decision

### 1. Pages are the Markdown entries; everything else travels as an asset

`notionZipToNotes(bytes)` reads the archive and answers with one note per `.md` entry, converted by
the same `markdownToOrg` the folder import uses — nothing here parses Markdown a second time. Every
other entry becomes an `ImportAsset` under its path in the archive, so a page that points at
`My Page abc…/image.png` finds those bytes exactly where its own link says they are.

### 2. Notion's id comes off the title, and stays in the path

Every export appends a 32-character id to a page's name: `间隔重复 1f2e…b3.md`. The **title** drops
it — a note called `间隔重复 1f2e…b3` is a note nobody finds again — while the **path** keeps it,
because that path is what the page's links are resolved against. A page that titled itself with a
front matter or a first heading keeps that title instead (`ADR-0075`).

### 3. A link is percent-encoded; a file name is not

A Notion folder with a space in its name is written `My%20Page%201f2e…/image.png` in the Markdown,
and the file on disk is `My Page 1f2e…/image.png`. `resolveRelative` now decodes percent-escapes (and
leaves a bare `%` alone rather than throwing), which is also a fix for folder imports of any Markdown
written the same way.

### 4. A `.csv` is a database, and is reported

A row of a table is not prose. Turning a Notion database into an Org table means deciding about
columns, types and relations, and this import does not take that decision on the reader's behalf:
`KeptLine.reason` gains `database`, and the plan says 「N 个数据库（CSV）没有导入」.

### 5. Only what a note points at is copied, and the report stops lying about pictures

Two corrections came with this reader, both about honesty rather than about Notion:

* the files a reader produces are now filtered by **what a note actually references**, the same rule
  a folder's pictures have had since `ADR-0077` — an export carries files nothing in it points at;
* a Markdown image whose file **did** come along is no longer reported as 「只留了链接（文件没有
  复制）」. The reader marks every image that way because it cannot know whether the file exists;
  the planner can, and now removes the line when the picture is being copied.

## Consequences

* Every format the PRD named for import is now readable: Markdown, plain text, HTML, OPML, Word,
  Evernote and Notion. A Notion page arrives as a note with its name intact, its text converted, its
  pictures and files beside it, and its databases named rather than mangled.
* Pages are **flat** in `notes/` (the workspace has no folders), so a nested export loses its tree —
  which is `ADR-0002`'s shape for notes, and is what the note list and the tag vocabulary are for.
* Measured in the running application with a zip built the way Notion writes one
  (`docs/guides/ui-probes.md`, the `demo` dataset): the plan said 「会新建 1 篇笔记 · 复制 1 个媒体
  文件」, the row said 「1 个媒体 · 1 个数据库（CSV）没有导入」, and the imported note drew the
  picture from the stored copy.
* **Still open, and named**: importing a `.csv` as an Org table, Notion's HTML export (a different
  shape), database relations (a `relation` column is a link graph, not a cell), and choosing a
  target folder (AC8).
* `pnpm verify` remains the gate.

## Alternatives considered

* **Read the export's HTML instead.** Notion's HTML export is a different shape with its own reader,
  and Markdown is the one that carries the author's text closest to the file.
* **Keep the id in the title.** It is stable and unique, and it is not a name: `间隔重复 1f2e…`.
* **Suffix collisions instead of stripping ids.** Titles repeat across a notebook by nature, and the
  note repository already refuses to overwrite (`createMany` chooses a free path).
* **Convert `.csv` to an Org table on the way in.** Real work with real decisions (types, escaping,
  a database's own name), and a wrong table is worse than a named file.
* **Treat any `.zip` as Notion.** The reader reads what is *there*: an archive with no Markdown
  answers with no notes, and the plan says the file had nothing in it.
