# ADR-0007: Journal File Layout for the Inbox

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: Inbox capture and review (`F-CI-001`), storage adapters, workspace settings
* **Related**: ADR-0002 (plain text is the source of truth)

## Context

`F-CI-001` describes the Inbox as a persistent, editable log whose entries are
kept in time order and revisited later. The first implementation stored every
capture in a single `inbox.org` managed by the application, with the UI rendering
that file as a list of cards.

That shape has costs that grow with use:

* One file grows without bound, which works against the PRD's performance
  targets (a 10,000-block document in under a second; 50,000 notes in a
  workspace).
* Every capture rewrites the whole file, so a crash or conflict costs the whole
  log rather than one day.
* Version control diffs are enormous and cross-day changes are indistinguishable.
* Rendering forced a parse → cards → re-serialise round-trip, which required
  machinery to preserve blocks the application did not write. That machinery was
  a symptom: the view had become the editing surface, contradicting ADR-0002
  decision 5.

Emacs' `org-journal` has solved the same problem for the same reason. It stores
one file per period, selected by `org-journal-file-type` (`daily` by default,
also `weekly`, `monthly`, `yearly`), with entries as headings inside the file.

## Decision

**The Inbox is a journal directory, not a single file.**

### 1. One file per period, granularity configurable

| Granularity | Period | File name |
| :--- | :--- | :--- |
| `daily` | the day itself | `journal/2026/2026-09-13.org` |
| `weekly` (default) | Monday of the ISO week | `journal/2026/2026-09-07.org` |
| `monthly` | the first of the month | `journal/2026/2026-09-01.org` |
| `yearly` | the first of January | `journal/2026/2026-01-01.org` |

**Every granularity names its file after the first day of its period, using one
`YYYY-MM-DD` pattern.** The period only decides *which* day that is: it changes
data, not format. This mirrors `org-journal`, where `org-journal-file-type`
selects the period while `org-journal-file-format` stays the same for all of
them, and it means:

* one parser, one path builder and one ordering rule for every granularity, so
  adding a period cannot add a code path;
* ids remain sortable as plain text, so "newest first" is a string comparison;
* the year subdirectory is always the calendar year of that first day, which is
  why a week beginning in late December is stored under the earlier year;
* directory listings stay bounded at the scale the PRD targets.

OrgDown defaults to `weekly`, deviating from `org-journal`'s `daily` default. A
week is the smallest period that keeps both the file count and the cost of
rewriting a bucket bounded for a log that accumulates every day, while staying
fine enough to read as a journal. A daily log would otherwise create one file
per day from the first session onward, and every capture would rewrite that
day's file. `daily` remains available for users who want one file per day.

### 2. Granularity is a workspace setting, never a mixed state

A workspace uses exactly one granularity. Switching it is an explicit migration
presented to the user, never a silent change that leaves the directory holding
two incompatible layouts.

### 3. An entry is a heading with a complete property drawer

Entries carry `:ID:`, `:CREATED:` and `:UPDATED:` with absolute ISO 8601 UTC
timestamps, so the moment of capture is recoverable regardless of how the file
is bucketed. This reuses the identity strategy from `F-OE-001` 4.1 and keeps
`orgdown://inbox/<id>` references stable across a granularity migration.

Buckets coarser than `daily` — including the default `weekly` — group entries
under a date heading, matching `org-journal` and keeping the file readable and
agenda-compatible. Readers tolerate the absence of those headings, so a file
stays valid whether or not OrgDown wrote the grouping.

### 4. The waterfall is a derived view, never a source

The Inbox screen aggregates across buckets for display. It is read-only with
respect to layout: it never regenerates a bucket file from the aggregate.
Editing happens on the bucket document itself, which is the authoritative text
under ADR-0002. This removes the round-trip from the edit path entirely.

### 5. Aggregation is lazy and bounded

The view loads the newest buckets first and fetches older ones as the user
scrolls. It must never scan the whole journal to paint the first screen; the
workspace may hold tens of thousands of entries.

### 6. Capture targets the bucket that contains the entry's timestamp

Capturing for today writes to today's bucket. Capturing with a past timestamp —
backfilling a note, or importing — writes to that date's bucket, which may
already exist or may be created. Capture is not implicitly "append to now".

### 7. Storage must support listing and nested paths

The storage port gains directory listing and nested workspace-relative paths.
Adapters: the File System Access API walks real directories, browser storage
uses key-prefix scans, and memory storage is trivial.

## Consequences

### Positive

* Write cost is bounded by one period, and a failed write risks one bucket.
* Diffs, backups and (later) sync are per-bucket, so concurrent devices editing
  different days do not conflict.
* Archiving is a file operation a user can perform without OrgDown.
* Day, week, month and year views all reduce to reading different buckets of the
  same shape.
* The edit path no longer parses and re-serialises, which retires the opaque-block
  workaround described in the context.

### Negative

* Cross-bucket operations (search, "all open tasks", backlinks) now require a
  derived index rather than a single file scan. This is expected under ADR-0002
  but brings `F-OE-014` forward.
* The application must resolve, list and order paths, so the storage port is no
  longer a flat key-value store.
* A bucket file can contain nested headings, so the parser must handle heading
  levels rather than assuming one entry per level-1 heading. This promotes the
  generic block parser from Stage 2 into the Inbox migration.
* A file name alone no longer reveals its period, so the configured granularity
  is load-bearing when reading: the same name is a valid daily *and* weekly
  bucket, and the reader only knows which by consulting the workspace setting.
  The canonical-first-day check turns a mis-named file into a hard failure
  rather than a silent misread, and the setting is stored with the workspace so
  it cannot drift without a migration.
* Changing granularity is a user-visible migration.

## Alternatives considered

* **Keep a single `inbox.org`.** Rejected: unbounded growth, whole-file rewrites,
  unusable diffs, and a UI that must regenerate the file.
* **One file per entry.** Rejected: thousands of tiny files, hostile to Org Mode
  tooling and to agenda generation, and each capture creates a file rather than
  appending.
* **Bucket by calendar month only.** Rejected as the sole option: it satisfies
  write cost but removes the daily view that journaling users expect. Granularity
  is therefore a setting.
* **Bucket by date but keep the aggregate authoritative.** Rejected: two sources
  of truth, and the aggregate would be the one users edit.

## Compliance

* Bucket path resolution and ordering live in `packages/orgdown-core` and are
  covered by tests, including period starts that fall in the previous calendar
  year and files that are not the first day of their period.
* A workspace with mixed bucket granularities is a defect, not a supported state.
* No code may regenerate a bucket file from the aggregated view.
