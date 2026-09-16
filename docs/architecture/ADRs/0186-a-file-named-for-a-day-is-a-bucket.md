# ADR-0186: A File Named for a Day Is a Bucket

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (a defect found while measuring `ADR-0185`;
  the backlog's `B10`)
* **Scope**: `packages/orgdown-core/src/journal/paths.ts`
  (`parseJournalBucketPath`), `apps/web/src/entities/journal-entry/api/journal-repository.test.ts`,
  `scripts/day-named-journal-file-probe.mjs` (new); `ADR-0002` (plain text is the
  truth), `ADR-0007` (the journal layout), `ADR-0185` (where this was found)

## Context

`ADR-0007` fixes how a workspace **writes** its journal: one file per period,
named after the period's first day, in `journal/<year>/`. The reader took the
same rule as its test for what exists — `parseJournalBucketPath` resolved the
parsed date back through `resolveJournalBucket` and accepted the file only when
the two paths were equal.

That makes the workspace setting load-bearing for *reading*, and a setting is not
a fact about the text. Two everyday situations lose text:

* **The granularity changed.** A workspace that was `daily` for a year, set to
  `weekly` this year, keeps every daily file: `journal/2026/2026-09-16.org` is a
  Wednesday, so it is not a week's first day, so the timeline does not see it.
  Nothing was moved and nothing was deleted — the entry simply is not there.
* **Emacs wrote it.** `org-journal`'s default is a file per day. A user who keeps
  writing in Emacs and reading here gets exactly the same silence.

Measured before the fix (a folder with one Wednesday bucket and no `.orgdown/`,
so the default `weekly`): the timeline showed **0 entries** while the file sat in
`journal/2026/`. `ADR-0002` says the text is the only truth and everything else is
derived from it; a derived view that cannot see a file is a defect in the view,
not a statement about the workspace.

## Decision

### 1. The granularity decides where a **new** bucket goes, not what can be read

`parseJournalBucketPath` accepts any file in `journal/<year>/` whose name is a
**real day**, and files it under that day:

```ts
parseJournalBucketPath('journal/2026/2026-09-16.org', 'weekly')
// → { id: '2026-09-16', path: 'journal/2026/2026-09-16.org', granularity: 'daily' }
```

Writing is unchanged: a capture still lands in the bucket
`resolveJournalBucket(now, granularity)` names, so a weekly workspace keeps
writing weeks. A leftover daily file stays where it is and is read as the day it
is named for — which is also what the calendar, the search index and the task
lists all read (`ref.entry.day === '' ? ref.bucket.id : ref.entry.day`, one rule).

### 2. What is still refused

* a name that is not a day — `journal/2026/scratch.org`, `journal/2026/2026-09.org`;
* a day that does not exist — `2026-02-30`, `2026-13-01` (the `Date` constructor
  rolls those over, so the parsed date is compared back to what was written);
* a path that is not `journal/<4-digit year>/<file>.org` — `journal/2026-09-16.org`,
  `notes/2026/2026-09-16.org`, or a `.txt` beside the buckets.

### 3. A file's own day beats a disagreeing folder

The directory's year is no longer compared against the name. Moving a file
between year folders by hand — fixing a year, moving a January file into the
previous folder — must not make its contents disappear either. The path stays
what it is on disk, so edits and undo still reach the file the user has.

### 4. The bucket reports the granularity it is appended under

The returned bucket keeps the workspace's granularity when the day really is the
period's first day under it (so the round trip through `resolveJournalBucket` is
still the identity), and `daily` otherwise. `journal/file.ts` reads that field
when appending: a file named for one day is appended to as a one-day file, while
a week's file gets the date heading its layout needs.

## Consequences

* **Measured on the packaged application**
  (`scripts/day-named-journal-file-probe.mjs`): a folder with a Wednesday file, a
  Friday file and one Wednesday file moved into the `2025/` folder — no
  `.orgdown/` at all, so the default weekly setting — shows all three on the
  timeline, and `journal/2026/scratch.org` is still left alone.
* **Falsified the other way**: putting the old equality back fails three core
  tests (`reads a day-named file the current setting would not have written`,
  `takes a file's own day even when its directory disagrees`, `lists a weekly
  workspace's leftover daily files too`) and one repository test (`reads a
  day-named file this workspace would not have written`).
* **`ADR-0007` is untouched**: the writing layout is still one file per period
  named after its first day. This record separates the *layout* (how this
  application writes) from the *reader* (which text it can see), which is what
  `ADR-0002` asks of every derived view.
* **The Inbox can now hold two files for one week** (a leftover Monday file and a
  Wednesday one, when the setting is `weekly`). That is honest — both are read,
  and the writer keeps its own layout — but the two are not merged: merging would
  rewrite the user's files to make a setting true.
* **Named, not hidden**: a file in `journal/` that is not named for a day is
  still not a bucket and is not shown anywhere in the application. That is now
  the *only* remaining case, it is registered as `B10` in the backlog, and the
  decision it needs is what to do with such a file (say it exists, or import it)
  rather than a second reading rule. The same question for `notes/` (a file that
  is not a note) is tracked with it.
* **Also fixed on the way past**: rows 92 and 118 of
  `docs/architecture/module-map.md` were missing their closing table pipe, so
  those two rows rendered with an extra cell. Register hygiene, `F4`.

## Alternatives considered

* **Keep the strict rule and warn when a file is skipped.** Rejected as the
  primary fix: a warning about text the application can read perfectly well is
  an apology for hiding it, and it would leave the entry missing from search,
  the calendar and tasks as well.
* **Rewrite the workspace to the configured granularity** (merge daily files into
  their week). Rejected: it edits the user's files to make a *setting* true, and
  the history of when each entry was written lives in those files.
* **Infer the granularity from the files present** (daily files ⇒ this workspace
  is daily). Rejected: the setting is the user's answer, and a single old file
  would silently change where new entries go.
* **Accept any `.org` file under `journal/`** (including `scratch.org`).
  Rejected for now: a bucket has to name a period for the waterfall, the day
  headings and the calendar to have any meaning; a file with no day is a
  different question (`B10`), and inventing a day for it would be invention.

## Compliance

* `packages/orgdown-core/src/journal/paths.test.ts` — the day-named file, the
  disagreeing year folder, the still-refused names and dates, the exact round
  trip for period starts, and the ordering of mixed files
  (**three of these fail against the old equality**).
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — a lone
  Wednesday file in a weekly workspace is listed, read, and carries its own day
  (**fails against the old equality**).
* `node scripts/day-named-journal-file-probe.mjs` — the measurement in
  Consequences.
* `pnpm verify` — the whole gate.
