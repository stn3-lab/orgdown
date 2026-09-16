# ADR-0096: A Note Leaves as a File of Its Own

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export` (`src/note-archive.ts`, `src/html-document.ts`);
  `apps/web` (`pages/NotesPage.tsx`); `F-OI-001` AC6; `ADR-0085` (the zip writer, written for
  `.docx`), `ADR-0086` (a book is a package of the same document), `ADR-0083` (a note is reached
  by its name)

## Context

`F-OI-001` AC6 asks for two shapes: many notes as one document, and many notes **as a zip in which
each note is its own file**. The first has been available since the export feature existed; the
second was named as missing in the feature document — *"打包成 zip（每篇一个文件）"* — and the
ingredient it was waiting for arrived with Word and EPUB: a zip **writer** with no dependency
behind it (`ADR-0085`), deterministic enough that two exports of an unchanged vault are the same
bytes.

Everything that was still missing was a decision about **names and shape** rather than about
archives.

## Decision

### 1. A file is named after the note

`noteFileNames(notes, extension)` returns one name per note, in the order the list shows them:

* the name is the note's **title**, not its slug — a title is what a person recognises, and
  `ADR-0083` says the same thing about opening a note;
* characters no file name may hold on any platform this ships to (`\ / : * ? " < > |`, control
  characters) become `-`, runs of whitespace collapse, and a name may not begin or end with a dot
  or a space: an exported note has to open wherever it lands, not only where it was written;
* a title longer than 96 characters is cut. That is not a filesystem limit but a limit on how much
  of a sentence becomes a file name, and the first ninety-six characters of a sentence are still
  recognisably that sentence;
* **two notes with the same title are both numbered** (`周报.md`, `周报 2.md`, …), compared with
  case folded, because one file quietly overwriting another would lose a note in the act of
  exporting it — and because a folder may not hold `Notes.md` and `notes.md` side by side.

### 2. One note, one document — with its own heading levels

A note that is a file of its own is not the same rendering as a note that is a section of somebody
else's document, and the difference is the heading level:

| | title | the note's `*` heading |
| :--- | :--- | :--- |
| a bundle (`F-OI-001`, `ADR-0085`'s exports) | the document's `<h1>` / `#` | the note is a `##` section, so `*` is `###` (`headingOffset: 2`) |
| one note, one file (this ADR) | the note's own `<h1>` / `#` | one level in: `<h2>` / `##` (`headingOffset: 1`) |

The first row is a **fix**: the bundle export wrote a note's body with no offset at all, so every
note's first heading arrived as another `<h1>`, competing with the document's own title and
skipping a level on the way down. The offset mechanism was already there and already used
elsewhere; the note path simply was not passing it.

### 3. The archive is the writer from `ADR-0085`, and the same renderers

`exportNoteArchive` packs `zipEntries` — the writer written for `.docx`, reused for `.epub`, and
now for a set of notes — with each file rendered by `noteAsMarkdown` / `noteAsHtml`. Those are the
per-note halves of the existing renderers (Markdown through `markdownBlock`, HTML through
`orgToHtml` and `buildHtmlDocument`), so a note is the same text whichever shape it leaves in, and
the export layout settings (`F-OI-002`) apply to a per-note HTML file exactly as they do to a
bundle.

The names are UTF-8 with the archive's UTF-8 flag set, which is what makes a Chinese title a file
name rather than a row of question marks.

### 4. It leaves through the same door as everything else

The zip is handed to the browser as a download (`downloadBytes`), from the notes list's export
menu, over **exactly the scope the menu's other items use** — the filter included. Two items in
one menu that exported different things would be a menu nobody can predict.

## Consequences

* A reader can now take their notes *back*: a folder of Markdown files to open in any editor, run a
  script over, or hand to another tool — which is the point of a text-first store, and the half of
  `F-OI-001` AC6 that was missing.
* Two defects were found while building it, both by looking at output this repository did not
  produce:
  * the bundle HTML export's heading levels (above) — found while writing the per-note renderer and
    comparing the two;
  * nothing about the archive itself: the UTF-8 flag is set, and macOS's own extractor and Python's
    `zipfile` both read the Chinese names. **Info-ZIP's `unzip` 6.00 that ships with macOS shows
    them as `??????.md`** — a limitation of that old command-line tool rather than of the file,
    which is worth knowing before somebody reports it as a bug.
* Still open, and named: a zip of **journal entries** as well (the entries half of the export has
  its own shapes and no AC asking for it yet), an `index.md` or manifest inside the archive (the
  EPUB has a navigation document because a book needs one; a folder of Markdown files does not),
  the folder option the function supports and the menu does not offer, and writing the files
  straight into a folder the user picks via the File System Access API.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Write the files into a folder the user picks** (`showDirectoryPicker`). The application has the
  permission and the storage port, so this is genuinely possible — and it is a *different*
  promise: it works in the shell and in Chromium, not in every browser; it leaves the notes inside
  a folder the application then has no relationship with; and it cannot be sent to somebody. A zip
  is one file, from every browser, that can be attached to a message.
* **Name files after the slug.** Stable, unique, and unreadable — an address in a file name. The
  collision rule above is the price of using the name a person knows.
* **Number duplicates with a timestamp or a hash.** Stable under re-export, which is nice, and
  meaningless in a folder listing. `周报 2.md` is what a file manager would have produced.
* **One big Markdown file per note with the whole bundle's headings.** That is the bundle export
  with extra steps, and it makes each file depend on the others' titles.
* **EPUB or PDF per note, zipped.** EPUB already exists and already packages a *book*; a zip of
  books is a library, and `F-OI-001` is about notes leaving as notes.
* **Let the page pass its own renderer** (what the first version did). It looked flexible and it
  put the "one note, one document" rule in a page component, where the next caller would have
  copied it — the same reason `blockPanelOf` and `mediaKindOf` live in the packages.

## Compliance

* `packages/orgdown-export/src/note-archive.test.ts` — the naming rules (a title becomes a name;
  Windows' illegal set becomes `-`; leading dots and surrounding whitespace go; duplicates are
  numbered; case is folded when looking for one; a title that is a sentence is cut; a note with no
  title still gets a file; the extension follows the format); the archive is read back with
  `node:zlib` rather than with our own reader (one file per note, in order, a folder when one is
  named, HTML when asked for, the same bytes for the same notes, nothing but a valid archive when
  there is nothing to export); and one note as its own document says its title once with its
  headings one level in, in Markdown and in HTML.
* `apps/web/src/pages/NotesPage.test.tsx` — the menu item exports a zip whose entries are the notes
  the list was showing, as `orgdown-notes.zip` with `application/zip`.
* Measured against the running application and **read by programs that are not ours**
  (`docs/guides/ui-probes.md`, the `demo` dataset): the downloaded archive listed and tested
  cleanly with Info-ZIP (`unzip -t`: "No errors detected in compressed data"), and **macOS's own
  extractor (`ditto`, what Finder uses) and Python's `zipfile`** read the names as
  `周回顾.md`, `开始之前.md`, `间隔重复.md`. An extracted note begins
  `# 间隔重复` then `## 为什么有效` — one title, headings one level in. The HTML archive's copy of
  the same note is a standalone document with exactly one `<h1>`.
* `pnpm verify` — the whole gate.
