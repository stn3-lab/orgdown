# ADR-0077: A Folder Arrives With Its Pictures

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-import/**`, `pages/NotesPage.tsx`);
  `packages/orgdown-core` (`journal/attachments.ts`'s conventions, unchanged);
  `F-DP-006` US1 AC1/AC9/AC10; `ADR-0002`, `ADR-0016`, `ADR-0075`

## Context

`ADR-0075` brought Markdown in, file by file, and said what it left alone. Two of
`F-DP-006` US1's acceptance criteria were still open, and they are the ones that
decide whether an import is usable on a real vault:

* **AC9 — media comes with the notes.** `ADR-0075` reported "1 张图片只留了链接
  （文件没有复制）". That is honest, and a note whose picture is a link into a
  folder that was never imported has arrived half-broken — which is exactly the
  outcome somebody migrating from another application is trying to avoid.
* **AC10 — progress, and a report of what failed.** A vault is hundreds of files
  and its assets; a picker that reads them silently, then writes them silently,
  is a dialog that appears to hang.

There was also a shape problem: a **file** picker cannot express "this folder and
everything under it", and a vault's links are *relative to the note that wrote
them* (`./img/a.png`, `../shared/b.png`) — which only means something if the
import knows where each file sat.

## Decision

### 1. A folder is a first-class choice, and relative means relative

The dialog offers both pickers, and both feed one plan. A folder hand-over
carries each file's path (`webkitRelativePath`), and that path is what a link
inside the note is resolved against (`resolveRelative`). `..` is honoured because
Markdown uses it, and a path that climbs above what the user chose is answered
with `null` rather than with an invented location: importing a file from outside
the folder somebody picked is not this feature's business.

### 2. Only the media a note points at is copied

A vault's `assets/` folder can be gigabytes. The plan copies the pictures that
are *referenced* and reports the rest by count (`N 个没有被引用的文件不复制`): an
import is not a backup, and silently doubling somebody's disk usage is not a
kindness.

What counts as media is the extension list the application already knows, plus
`.pdf` — a file a note points at is a file, whether or not a `<video>` tag could
show it (`packages/orgdown-core`'s attachment conventions, unchanged).

### 3. A copied picture becomes an ordinary attachment

Media is stored through the same path as every other attachment
(`journal/attachments/<id>.<ext>`, `attachmentRepository.save`), and the note's
link is rewritten to the spelling the application already uses
(`[[file:journal/attachments/…][label]]`). Nothing about an imported picture is
special afterwards: it renders inline, it is found by `attachmentPathsIn`, and it
travels with the folder.

### 4. What a note points at is read from the *converted* body

The planner finds media by scanning the converted Org body for links, not by
scanning the Markdown again. The converter is what decided `![alt](src)` is a
link to a file; a second reader of the same syntax would be a second thing to
keep in step, which is the rule `ADR-0002` exists to state.

### 5. Progress is a line, and failure is a name

Reading a folder says `正在读取 42/300`; copying media says `正在复制媒体 3/7`;
writing notes says `正在写入笔记 5/12`. A file that cannot be read or written is
**named** in the result and does not stop the rest: importing a vault is exactly
where "one bad file aborts everything" wastes an hour.

### 6. One history step for the notes, and the truth about the pictures

The notes are still one `Cmd+Z` (`ADR-0016`). The copied media is **not in the
history**, because attachment files never have been — the history is a list of
text edits, and a picture is not text. The dialog says so in those words
(「笔记可以一次撤销，复制进来的媒体文件不在撤销历史里」) rather than promising an
undo that would leave the pictures behind.

## Consequences

* Importing a real vault now brings the notes *and* what they point at, with a
  plan that says how much of each, and a result that names what failed.
* The importer's two halves are both verifiable without a browser: the planner
  resolves paths and matches media (`import-notes.test.ts`), and the page copies
  it and rewrites the links (`NotesPage.test.tsx`). Measured in a real browser
  with a real folder (`docs/guides/ui-probes.md`): a folder holding one Markdown
  file and one PNG produced the plan 「会新建 1 篇笔记 · 复制 1 个媒体文件」, and the
  imported note drew the picture out of `journal/attachments/`.
* `F-DP-006` US1's first three criteria are now answered for Markdown: formats
  (Markdown and plain text), faithful conversion, and media that arrives with
  the note. HTML, OPML, ENEX, DOCX and Notion are still open, and the report's
  shape is what those will follow.
* A folder import is slower than a file import, and it is honest about it: the
  read, the copies and the writes each move a counter rather than a spinner.

## Alternatives considered

* **Copy every media file in the folder.** Simpler to explain, and it turns a
  notes import into a disk-space decision nobody made.
* **Leave media where it is and link to the original path.** Rejected: a link out
  of the workspace breaks the moment the folder moves, and the reading surface
  cannot draw a file outside the workspace.
* **Keep the file's own name for the attachment** (`journal/attachments/a.png`).
  Friendlier to read, and it makes two `a.png` from different folders collide;
  attachments are named by id for the same reason they always were.
* **Import into a subfolder per source folder.** Honest to the shape of a vault,
  and it invents a hierarchy this application does not have: a note's identity is
  its title, and its place is `notes/`.
* **Track the copies in the undo history.** The right answer if the history ever
  handles bytes; today it is a list of text edits (`ADR-0016`), and inventing a
  second kind of step to make one sentence true is the wrong trade.
* **A folder picker only.** Fewer controls; a person migrating two files should
  not have to make a folder for them.

## Compliance

* `apps/web/src/features/note-import/model/import-notes.test.ts` — a link resolves
  against the note's own folder, `..` is honoured and climbing above the chosen
  folder is refused; only referenced media is copied and the rest is reported;
  copied links are rewritten, uncopied ones are left alone; media is told apart
  from documents by name.
* `apps/web/src/pages/NotesPage.test.tsx` — a folder (three files, one of them
  unused) produces a plan naming one note and one picture; importing writes the
  picture into `journal/attachments/` and the note points at the copy rather than
  at the source path; the result names the counts and says which half is
  undoable.
* Run in a real browser against a real folder: the plan read the folder's own
  relative path, copied the one referenced PNG, and the imported note drew it.
* `pnpm verify` — the whole gate.
