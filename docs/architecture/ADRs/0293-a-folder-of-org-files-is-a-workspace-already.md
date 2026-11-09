# ADR-0293: A Folder of Org Files Is a Workspace Already

* **Status**: Accepted, revised by ADR-0328
* **Date**: 2026-10-31
* **Deciders**: OrgDown product owner and maintainers (raised in use: choosing a
  folder kept in Emacs as the workspace showed an empty application and said
  nothing)
* **Revises**: `ADR-0188` (the files a notes directory cannot read are still
  named; adoption adds the files that are read), `ADR-0180` (the export carries
  the user's writing — now including notes that do not live in `notes/`)
* **Scope**: `packages/orgdown-core/src/notes/adoption.ts`,
  `apps/web/src/shared/lib/workspace/adopted-notes.ts`,
  `apps/web/src/app/providers/workspace-provider.tsx`,
  `apps/web/src/features/workspace-export/model/workspace-files.ts`

## Context

A workspace this application makes has a fixed layout: notes are
`notes/<slug>.org`, journal entries are `journal/<year>/<date>.org`. Every
surface — the editor, the timeline, version history, `#+INCLUDE:`, the export —
builds those paths and reads through them.

A folder somebody has kept in another program does not have that layout. Its
notes are `.org` files standing where they were written, usually at the root,
often in subdirectories beside images and other programs' files. Pointing the
application at such a folder produced an empty application with no message: the
repositories asked for `notes/`, the directory did not exist, and a missing
directory is an empty list. Nothing was broken; the application was simply
looking somewhere else.

The layout is not a fact about the user's writing — it is a fact about where
this application decided to put writing it created. A folder that already holds
Org files is a workspace in the same sense: it is a folder the user keeps their
writing in.

## Decision

### 1. An Org folder is adopted when it has to be

A workspace is read from the folder itself when both hold:

1. `notes/` holds **no note of its own** — no `notes/<slug>.org` file;
2. at least one `.org` file exists outside `notes/`, outside `journal/`, and
   outside any dot-folder.

Otherwise every path behaves exactly as it did. This is what keeps the rule
from changing the application it was written for: a new workspace still creates
its first note in `notes/`, a workspace with notes of its own is never
second-guessed, and a folder with no Org file at all is still an empty
workspace rather than a guess.

`.org` and nothing else: an adopted folder holds images, PDFs and other
programs' files beside the text, and none of them is a note. `journal/` is
excluded because it already has a reader that knows what its files are;
dot-folders because that is where editors and tools keep their own state
(`.git`, `.trash`, `.orgdown`).

An empty or half-filled `notes/` does not block adoption, and whatever it does
hold is still reported: a `notes/草稿.md` remains a file the notes list says it
cannot read (`ADR-0188`), which is what it was before too.

### 2. Files are read where they are and never moved

Adoption is a way of looking, not a migration. No file is renamed, moved, or
rewritten because the application opened it. The `notes/` directory is not
created; a note written in an adopted workspace is written at the folder's
root, and a note deleted or renamed there is the file that is deleted or
renamed.

The user's instruction was exactly this, and it is also the reason the feature
can be trusted: opening a folder must be safe to do before you have decided to
keep the application.

### 3. The address stays `notes/<slug>.org`

Nothing above the storage carrier learns about adoption. The editor, version
history, the timeline's note references, `#+INCLUDE:` and every link keep
building `notes/<slug>.org`; a carrier decorator
(`withAdoptedNotes`, wrapping the carrier the same way `withSnapshots` does)
maps that path to the file's real path on read, write, remove and
`modifiedAt`.

One value in core says where the notes are (`noteCatalog(listing)`), and the
carrier, the export and the notes repository all ask it. Two of them
disagreeing would be a workspace whose files are half visible, so the answer is
one value rather than a rule each caller re-implements.

An address for a name that is not in the adopted set — a note just created —
resolves to `notes/<slug>.org`, which in an adopted workspace means the file at
the root.

### 4. A name is the file's own name, qualified when it must be

An adopted note's slug is its file's name without `.org`. Two files may share a
name — `linux.org` at the root and `books/linux.org` below it — because a
workspace's notes are addressed by name and only one of them can keep it. The
later one is addressed by the folders it sits in: `books-linux`. If that is
taken too, `-2`, `-3`, … (the suffix every file listing uses). Both stay
readable, and neither file changes.

The order is depth first, then path order: the file nearest the top of the
folder keeps its plain name. It is a rule rather than a coincidence, so the
same folder always reads the same way, whatever order the carrier listed it in.

### 5. The export carries adopted notes

The export's question is "what is the user's writing" (`ADR-0180`), and in an
adopted workspace the answer is not the two directories the application
writes: the notes it found are the writing, wherever they are. The export
unions its own files with the adopted set and keeps excluding `.orgdown/`.

## Consequences

* Choosing a folder kept in Emacs now shows its notes, its subfolders
  included, and writes back to those files. Existing links and `#+INCLUDE:`
  paths that point at the folder's real layout keep working, since they resolve
  against the carrier, which reads the folder as it is.
* The timeline is unchanged: journal entries still require
  `journal/<year>/<date>.org` and the entry preamble. An adopted folder whose
  diary uses another layout reads as notes, not as entries.
* Two files that shared a name read as two notes (`linux`, `books-linux`); the
  qualification is visible in the address and in links to the note. Renaming a
  note renames its real file, which may change its qualified name — the notes
  repository's existing rename rules apply to the file that exists.
* An adopted workspace has no `notes/` directory. Anything that lists the
  directory rather than asking the catalog — today nothing does — would see
  none.
* The `notes/` layout is still what a new workspace gets, so this decision
  adds a reading rather than replacing the write path.

## Alternatives considered

* **Migrate the files into `notes/` on first open.** It would make every path
  work unchanged, but it modifies the user's folder before they have asked for
  anything, and a move is not reversible in the way reading is. This is the
  option the user ruled out.
* **Read the root always, merging it with `notes/`.** Two homes for the same
  note, and no rule for which file a new note goes to; a workspace that later
  gains `notes/` would silently change what its existing links mean.
* **Ask the user, on first open, whether to adopt the folder.** A question the
  folder can answer itself: if the notes are not in `notes/`, they are the
  `.org` files that are there. A prompt also has to be answered before anything
  is visible, which is the state this decision exists to remove.
* **Treat every `.org` as a note, `journal/` files included.** The journal has
  its own reader, its own paths and its own rules; listing its buckets as notes
  would show the same file twice under two names.

## Compliance

* `packages/orgdown-core/src/notes/adoption.test.ts` holds the catalog: the
  unchanged notes workspace, adoption, alias listing, duplicate names, the
  order rule, the `-2` count, an empty workspace staying on `notes/`, a dotted
  or empty `notes/` not blocking adoption, and `journal/`/`.orgdown/`
  exclusion.
* `apps/web/src/shared/lib/workspace/adopted-notes.test.ts` holds the carrier:
  read and write the real file, create at the root, remove the real file,
  `modifiedAt`, other directories untouched, and a workspace with notes of its
  own passing straight through.
* `apps/web/src/entities/note/api/note-repository.test.ts` holds the product's
  view: list, save, create and rename against an Org folder, with `notes/`
  still empty on disk afterwards.
* `apps/web/src/features/workspace-export/model/workspace-files.test.ts` holds
  the export of an adopted folder: its notes are in the archive, under the
  paths they have on disk.
