# ADR-0269: The Journal Reads in Both Directions

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (second pass of the Mist
  comparison against the prototype)
* **Scope**: `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`,
  `apps/web/src/features/journal-outline/model/group-entries-by-day.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/shared/lib/dom/scrollport.ts`, `scripts/*-probe.mjs`,
  `AGENTS.md`

## Context

The prototype lets a reader choose which end of the journal is the live end:
**最新在下** (the diary's own direction, and its default) or **最新在上** (a
feed). The composer follows that end, and detaches into a slim bar when the
reader has scrolled away from it.

The application had one order only — newest first — a floating composer parked
over the bottom of the card, and a first screen of explanatory prose above the
stream. That prose was there because the page had to teach its own arrangement;
the prototype does not explain, it arranges.

The product owner asked for the prototype's behaviour, chose **最新在下** as the
default, and asked for the rule that follows from the prose: a page does not
explain itself. If an operation needs a sentence to be understood, the
operation is not natural enough.

## Decision

### 1. `journalDirection` is a workspace setting

`WorkspaceSettings.journalDirection?: 'bottom' | 'top'`, default `'bottom'`.
The parser accepts only those two values and falls back to the default. It is a
reading habit stored with the workspace, like `groupEntriesBy`, not with the
machine: the files always store a record under its day either way.

The settings page carries the choice as one `Segmented` row (最新在下 /
最新在上) inside the existing journal-period section, so the number of settings
surfaces does not change.

### 2. One stream, one composer, two orders

* The repository's entries are newest-first. Reading forward reverses them
  before grouping; reading backward uses them as they are.
* The composer is **one node** in one place in the tree. Its placement is CSS
  `order` (first row when reading backward, after the last record when reading
  forward). Switching ends therefore never remounts it: the draft, the caret and
  the open menus survive.
* The composer is a record row when it stands at the live end — time column,
  dashed track, hollow node, `新记录 · 写进今天` — not a prompt card.
* Reading forward it is `position: sticky` at the bottom of the column. Once the
  reader is more than 120px from the live end it detaches: the time column
  leaves, the row stretches across the stream's gutters and paints an opaque
  surface with a hairline above it. Reading backward it does not float: the top
  of the stream is the live end.
* The “更早的记录” control moves to the older end with `order`: above the first
  record when reading forward, below the last when reading backward. The
  intersection observer is re-created when the end changes.

### 3. The page places the reader, and only follows when invited

Opening the journal, and changing ends, scroll the column to that end. A new
record follows the reader only when the reader was already within 120px of it;
a capture never moves somebody who went back to reread last week.

`scrollportOf()` moved to `shared/lib/dom/scrollport.ts`: the journal, the
timeline ruler and the composer all ask the same question, and the answer is the
`[data-main-scroll]` column inside the content card.

### 4. Movement stays screen-relative

A file's `up` means earlier in the file. Reading forward draws earlier rows
above, so the page flips the requested direction before calling
`repository.move`: “上移” moves the row up on screen whichever end the stream
starts at.

### 5. Search and export keep their own order

A search is a ranked answer to a question, not a diary. Its order — and the
order an export of those results carries — does not change with the reading
direction. The day summary also stops assuming newest-first: it reads the
earliest and latest clock time from the entries, so a folded day says the same
span in both directions.

### 6. The explanation leaves the page

The hero — a greeting, a sentence about what can be written, and a count of open
tasks — is gone. Today gets an ordinary day heading like every other day
(`今天 · N 条随记`), because there is no longer a single “top of the page” that
can speak for it. The empty state says one direction-neutral line:
`还没有记录。写一句，回车即可。`

`AGENTS.md` now carries the rule: a working surface does not explain how to use
itself; explanations belong in `docs/` or in help.

## Consequences

* An existing workspace that never chose a direction now reads forward. The
  choice is one row in settings, and the toolbar carries the same toggle.
* The floating capture rail (`data-composer-overlay`) is gone. A probe that
  looked for it must look for the inline composer and its detached state
  instead.
* Movement, the sentinel and the composer all depend on the direction; a test
  that asserted one order must say which end it means.
* The page has no prose above the stream. If a future affordance needs a
  sentence there, that is a signal to change the affordance.
