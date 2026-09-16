# ADR-0106: A Reader May Bring Its Own Files

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import` (`src/markdown.ts`'s `ImportedMarkdown.assets`, `src/enex.ts`);
  `apps/web` (`features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`); `F-DP-006` US1 AC5 (the attachment half);
  `ADR-0077` (media is copied and links are rewritten), `ADR-0091` (a Word file is read by unpacking
  it), `ADR-0105` (a notebook is many notes)

## Context

`ADR-0105` read Evernote's `.enex` and did the honest half: its pictures and PDFs, base64 inside the
XML, were **reported** rather than extracted. `AC5` asks for content **and attachments**, so that was
half an answer — and the reason it was hard is structural: every file the import copies had, until
now, come from the user's **disk**. The dialog hands over `File`s, the plan names them, and the writer
saves the blob the picker produced. A picture unpacked out of an export never existed as a file
anybody could hand over.

## Decision

### 1. A reader may return files of its own

`ImportedMarkdown` gains `assets?: readonly ImportAsset[]` — path, name, bytes — and a reader that
opens a container is the one that fills it. ENEX is the first: each `<resource>` is base64-decoded,
named from `<file-name>` (or `附件-N.<extension>` when the export named nothing), and carried out.

### 2. They join the media lookup, so the note's own links resolve against them

The planner registers each asset under **the source file's own folder** (`attachments/<name>`), which
is exactly where a folder import's pictures live. The note therefore links
`[[attachments/白板.png][白板.png]]` — a plain relative link, **not** `file:` — and the existing rewrite
(`ADR-0077`) turns it into `[[file:journal/attachments/…][白板.png]]` when the copy is written. One
path for a picture, whoever produced it.

The plan carries the bytes (`ImportMedia.bytes`), and the dialog seeds its blob map from the plan, so
the writer's code did not have to learn a second kind of media.

### 3. The attachments are listed at the foot of the note, and the note says so

Where Evernote put each attachment is not recoverable here. ENML marks the place with
`<en-media hash="…">`, whose hash is the file's **MD5** — and the platform's digest (`crypto.subtle`)
offers SHA, not MD5. Matching by order would be a guess, and a picture that lands in the wrong
paragraph is worse than a picture listed at the end: the note keeps its text, and the files it carries
are named under it.

## Consequences

* `AC5` is met in both halves: a notebook's notes import with their content, and their pictures and
  PDFs arrive as real files beside the notes they came from.
* The seam is the one a Notion export (AC6 — a zip holding Markdown plus an assets folder) will need:
  a reader that produces files, a plan that carries them, and one writer that stores and re-links
  them.
* Measured in the running application with a real `.enex` written to disk (`docs/guides/ui-probes.md`,
  the `demo` dataset): the plan said 「会新建 2 篇笔记 · **复制 1 个媒体文件**」, the note's row said
  「1 个媒体」, and the imported note renders the picture from the stored copy (the editor draws an
  `<img>` whose `src` is a `blob:` URL of the file the import wrote).
* **Still open, and named**: the attachment's exact position in the note (above), **name collisions**
  — two exports at the top level that each carry `白板.png` register the same path, and the planner
  keeps the first, so the fix is a folder per source file — and writing ENEX tags onto the note, which
  `ADR-0105` left alone on purpose.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Extract to a folder the user picks.** A second file destination and a second set of permissions
  for something the import already has a home for (`journal/attachments/`).
* **Keep reporting them** (`ADR-0105`'s first version). Honest, and half of what the acceptance
  criterion asks for.
* **Match `<en-media>` by order.** A guess dressed as a fact; the file it guesses wrong is invisible
  until somebody reads the note.
* **Write the attachment inline as data.** A base64 blob inside an Org file: unreadable in Emacs,
  enormous in the editor, and the opposite of a file beside a file.
* **Only pictures, not PDFs.** The export carries both, and a PDF is one of Evernote's most common
  attachments; the media table is where that decision belongs, not here.

## Compliance

* `packages/orgdown-import/src/enex.test.ts` — the picture is decoded (the PNG signature is asserted
  byte for byte), named from `<file-name>`, linked at the foot of the note as a relative link, and no
  longer reported as something that was left behind.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — a `.enex` source plans two notes,
  the second one's `media` names `attachments/图.png`, the plan's media carries those bytes, and the
  body links them.
* Measured live: the probe quoted above, with the plan's 「复制 1 个媒体文件」 and the picture drawn
  from the stored copy.
* `pnpm verify` — the whole gate.
