# ADR-0188: A View Names the Files It Cannot Read

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B10`, the boundary
  `ADR-0186` left open)
* **Scope**: `packages/orgdown-core/src/workspace/unreadable.ts` (new),
  `journal/paths.ts` (`unreadableJournalFiles`), `notes/paths.ts`
  (`unreadableNoteFiles`), `apps/web/src/shared/components/UnreadableFilesNotice.tsx`
  (new), `shared/lib/workspace/unreadable-files.ts` (new),
  `pages/{JournalPage,NotesPage}.tsx`, `scripts/day-named-journal-file-probe.mjs`;
  `ADR-0002` (plain text is the truth), `ADR-0145` (a file that is refused
  speaks), `ADR-0186` (which files a bucket is)

## Context

The application manages two directories in somebody's folder: `journal/` and
`notes/`. Each has a view over it, and each view reads one shape of file — a
journal file named for a day (`ADR-0186`) and a note at `notes/<name>.org`.

Everything else in those directories is text a person put there: a draft copied
in from another program, a file written before a setting changed, a file moved
by hand. Those views ignore it, and **nothing said so**. `ADR-0186` shrank the
class — every day-named file is read now — and left exactly this one, which the
backlog registered as `B10` with two candidate answers: *say it exists*, or
*adopt it as a document*.

The second answer is not available on the terms this project keeps. A file with
no day in its name cannot be a bucket: the waterfall, the day sections and the
calendar all start from "which day is this", and inventing one is inventing a
fact about somebody's text. Renaming or importing the file would be the
application writing to a file nobody asked it to touch. The first answer is
already this application's stance for the same situation one step over: when a
file is too large to attach, the refusal **names it and gives the reason**
(`ADR-0145`). A file the reader cannot see deserves the same sentence.

## Decision

### 1. Each folder has one predicate for "what I cannot read"

`packages/orgdown-core` gains two functions, one per view:

* `unreadableJournalFiles(paths)` — files under `journal/` whose name is not a
  day;
* `unreadableNoteFiles(paths)` — files under `notes/` that are not
  `notes/<name>.org`.

Both are derived on every read, store nothing, and share one rule about what is
worth reporting at all (`isReportablePath`): a path with a dot-segment is
**skipped**. `.DS_Store`, `.gitkeep` and friends are the system's bookkeeping,
not somebody's writing, and a sentence that lists them teaches a reader to
ignore the sentence that matters.

**Attachments are not reported.** `journal/attachments/` holds screenshots,
recordings and files a plugin produced; they are read, by their own surfaces
(`F-CI-002`, `F-CI-005`). Reporting them would be a false alarm about the one
directory whose contents are *not* text.

The journal predicate is built on the same "is this name a day" helper as the
reader (`ADR-0186`), so the two can never disagree: a file cannot be both read
and complained about.

### 2. It is said where the reader would look, and it does not go away

The journal sentence is drawn at the **end of the timeline** — below 「更早的记录」,
which is where somebody scrolling for a file that did not appear arrives. The
note sentence is drawn in the **note list**, beside the notes it does not
include.

It is **not** a dismissible notice. The file is still there after a box is
closed, so a box would be the same silence in a louder costume; the sentence
disappears when the file does one of the two things that change the fact — it
becomes readable, or it leaves.

### 3. The sentence carries the names, the rule, and the reassurance

> 日记目录里还有 1 个文件这里读不了：journal/2026/scratch.org。时间线读的是按日期命名的日记文件（journal/\<年份\>/\<日期\>.org），这些文件没有被读过、也没有被改过。

Three names at most, then a count: a wall of twenty paths is not read, and the
count is the fact while the names are how to find them. 「这些文件没有被读过、也没有被改过」 is
there because somebody who has just been told their text is invisible needs to
know whether anything is at risk — nothing is: the application neither renamed,
moved nor rewrote it.

## Consequences

* **Measured on the packaged application**
  (`scripts/day-named-journal-file-probe.mjs`): a folder with
  `journal/2026/scratch.org`, `notes/草稿.md`, an attachment and a `.DS_Store` —
  the timeline names the first, the note list names the second, and neither
  `voice.m4a` nor `.DS_Store` appears in either sentence. The three day-named
  files are on the timeline in the same run, so "reported" and "read" are
  measured together.
* **Falsified the other way**: with `unreadableJournalFiles` returning nothing,
  the core test and the journal-page test both fail by name.
* **`B10` is done** — both halves it named (say it exists; the same stance for
  `notes/`) are implemented together, because two answers to one question is the
  thing this register keeps rejecting.
* **Named, not hidden**: the sentence offers no action. There is no
  「导进来」 button and no 「改成日记」 — importing a file is a write the user has
  not asked for, and the import dialog already exists for the formats the
  application reads (`F-DP-006`). The boundary that remains: a file in a
  subdirectory of `notes/` is reported as "not a note" (which it is), and the
  sentence is drawn only where the folder's own view is; a workspace whose
  `journal/` is full of strays will show one line, not a to-do list.

## Alternatives considered

* **Adopt unknown files as documents.** Rejected: a document with no day (or no
  name) makes the waterfall, the day headings and the calendar invent something;
  and reading more shapes is how a reader loses the ability to say what a
  workspace contains.
* **Move or rename the file into the layout.** Rejected: it is somebody's file
  in somebody's folder, reached by a path they can already see in any file
  manager. This application writes when asked.
* **A dismissible toast or a settings row.** Rejected: a toast is gone in five
  seconds (and the file is not), and a settings row is far from the place the
  reader was looking for their text.
* **Report every file, attachments included.** Rejected: those are read — the
  sentence would be false for the directory's most numerous contents.
* **Report dot-files too.** Rejected: `.DS_Store` is not a person's text, and a
  sentence that cries wolf about it is worse than no sentence.

## Compliance

* `packages/orgdown-core/src/journal/paths.test.ts` — the journal predicate, its
  dot-file and attachment exclusions, and that a day-named file is never
  reported (**fails when the predicate returns nothing**).
* `packages/orgdown-core/src/notes/paths.test.ts` — the note predicate over real
  paths, including a file in a subdirectory.
* `apps/web/src/shared/lib/workspace/unreadable-files.test.ts` — the sentence:
  names, the rule it restates, and the count once the list is long.
* `apps/web/src/pages/JournalPage.unreadable.test.tsx` — the line at the end of
  the timeline, and **no line** when every file is readable
  (**the first fails when the predicate returns nothing**).
* `apps/web/src/pages/NotesPage.test.tsx` — the same for the note list.
* `node scripts/day-named-journal-file-probe.mjs` — the measurement in
  Consequences.
* `pnpm verify` — the whole gate, which now also packages and checks the
  application (`ADR-0187`).
