# ADR-0099: A Block Travels to Another Note

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/org/edit.ts`: `cutRange`, `appendBlock`);
  `apps/web` (`entities/note/api/note-repository.ts`'s `moveBlock`,
  `features/quick-switcher`, `pages/NotePage.tsx`); `F-CI-003` US3.4 (the manual half),
  `F-OE-005`; `ADR-0094` (what a block is), `ADR-0083` (a note is reached by its name),
  `ADR-0022` (edits are undoable), `ADR-0002` (the file is the truth)

## Context

`F-CI-003` US3.4 asks for content to move **between** notes, and `ADR-0094` named it as the next
step after moving a block within one: a thought written in the wrong note is the most ordinary
thing there is, and until now the only ways were to copy it by hand or to open both files in
another editor.

Two things had to exist first, and both were already in the codebase:

* **what a block is** — `blockRangeAt` (`ADR-0094`), the innermost thing the caret is in;
* **an undo that spans files** — `recordAll`, whose own documentation says a batch that could only
  be undone one file at a time "is not undoable in any sense a user would recognise".

## Decision

### 1. A command, not a drag

「把这一段移到别的笔记…」 is a command-palette entry, offered while writing. Dragging a block onto
another note's tab or onto the sidebar is the more fluid gesture and it is **still open**; the
command is what the capability needs to exist at all, and it is reachable from the keyboard, which
is how this application is driven.

### 2. The caret's block, read from the editor that was being written in

The range comes from `focusedEditor()` — the same slot "fold every section" uses (`ADR-0062`) —
and not from the page's last caret report: the command is run from the palette, which takes the
focus, and a report is a render behind by then. The first version used the report and moved the
**first paragraph** instead of the one the caret was in; a test caught it.

### 3. Two files, one step, and the body is the coordinate space

`noteRepository.moveBlock(from, range, to)`:

* reads both files and works on their **bodies** (`parseNoteFile`/`replaceNoteBody`), because a
  body is what a caller holds — the editor shows a note's body, not its `#+TITLE:` line. The first
  version cut by *file* lines, so a range computed in body coordinates removed whatever was two
  lines further up; the test caught that too;
* cuts the range with `cutRange`, which **drops one of the blank lines the cut leaves behind** when
  both neighbours are blank: removing a paragraph from between two others otherwise leaves a double
  gap a person tidies by hand;
* appends with `appendBlock`, which puts the block in **its own paragraph** — one blank line, and a
  final newline, the way every other writer in this application ends a file;
* writes both files and records **one** history step with `recordAll`.

### 4. Where the block is going is chosen with the note picker

The target is picked with the **quick switcher's own picker** (`ADR-0083`), given a different
title. Two pickers would be two sets of ranking rules over the same list of notes; the only thing
that differs between "take me there" and "put this there" is one word of copy.

## Consequences

* A paragraph, an item with its children, a table, a code block or a whole section can be moved
  into another note, and `Cmd+Z` from the palette — or the 撤销 command — puts **both** files back,
  because it was one action.
* The notice says where it went and how to take it back: 「已移到《X》。想收回就从命令面板里撤销。」
  The editor's own `Cmd+Z` is CodeMirror's history and does not know about a write made by the
  repository, so the sentence names the path that does.
* **Still open, and named**: the drag (a block onto a note's tab or a sidebar row), **copy** rather
  than move (`Option`-drag, the usual modifier), moving *into* a chosen place rather than to the
  foot of the target, and moving a journal entry into a note — the last is close to the existing
  提升 (`ADR-0032`) and deserves its own decision about what happens to the entry.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Copy and delete as two actions.** Two undo steps for one intention, and a moment where the
  block exists twice — or not at all, if the second write fails.
* **Append to the prompt of the target's editor instead of the file.** It would depend on the
  target note being open, and would put unsaved text in a second place.
* **Let the palette pick with a text query.** The picker already ranks notes by title and recency
  (`ADR-0083`), and a query would be a second, worse one.
* **Put the block at the top of the target.** The foot is where writing continues, and a block
  arriving above the title-ish opening of a note would break its first paragraph.
* **Tidy the source file more aggressively** (remove the blank run entirely, or reflow). The file
  is the user's (`ADR-0002`), and the one rule kept — one blank line of the pair — is the one that
  is always right.

## Compliance

* `packages/orgdown-core/src/org/edit.test.ts` — `cutRange` cuts a range out and hands it back,
  drops one of the two blank lines it left behind, leaves a deliberate run of blank lines alone,
  cuts a multi-line block and a whole document, and cuts nothing when the range is not one;
  `appendBlock` puts a block in its own paragraph, adds nothing to an empty document but the block,
  and does nothing for a block that is only whitespace.
* `apps/web/src/pages/NotePage.test.tsx` — the command moves the paragraph the caret is in out of
  one note and into another, the source keeps exactly one blank line where the block was, and
  **one** undo restores both files.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset): with the
  caret at the end of 「开始之前」, the palette's 「把这一段移到别的笔记…」 opened the note picker,
  choosing 「间隔重复」 removed the paragraph from the source and said
  「已移到《间隔重复》。想收回就从命令面板里撤销。」 Screenshot of the picker.
* `pnpm verify` — the whole gate.
