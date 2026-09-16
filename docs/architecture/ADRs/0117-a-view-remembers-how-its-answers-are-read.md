# ADR-0117: A View Remembers How Its Answers Are Read

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/lib/settings/workspace-settings.ts`,
  `features/journal-search/model/{saved-queries,view-order}.ts`,
  `features/journal-search/components/SaveQueryDialog.tsx`, `pages/JournalPage.tsx`,
  `entities/journal-entry/model/headline.ts`); `F-OE-014` (US14.9, US14.6); `ADR-0020` (a file's time
  comes from the carrier), `ADR-0049` (a document's path), `ADR-0070` (the stream's own grouping)

## Context

`F-OE-014` has carried "视图排序与分组" as the last thing its views were missing. Saving a query was
already done — a name, the query text, a row in the rail, a count, `/?q=…` — and what was left is
the part of a question that is about *reading* rather than about matching: 「还没处理」 wants the
oldest record first so the backlog is cleared from the front, and a coarse calendar so a month of
scuff marks is one section; a topic view wants its answers in an order that does not move every time
somebody touches a file.

Three facts shaped the decision. A view is **not a second kind of search** (`ADR-0067`): whatever it
shows, the query language can say. The stream already has a section size — `groupEntriesBy`, a
workspace reading habit — so a view's grouping is a per-view override of a decision that exists
rather than a new axis. And an entry's time is written in the file (`:CREATED:`), while a note's is
not: reading a note's modification time is a file read per note (`ADR-0020`), which a view of a
hundred notes must not pay just to reorder itself.

## Decision

### 1. A view carries two more fields, and neither is required

`SavedQuery` gains `sort` (`document` | `oldest` | `title`) and `group` (`day` | `month`). Both are
**absent by default**, and absence has a meaning rather than a fallback: `document` order — the order
the files themselves are in, which is what an ad-hoc search shows — and the workspace's own section
size. A view saved before these fields existed therefore keeps behaving exactly as it did, and a
reader who never thinks about them gets the search they already had.

An order or a section size nobody recognises is **dropped, not repaired**: a view that says "sort by
whatever" has not asked for anything.

### 2. The order applies to what is on screen, and to what an export carries

`sortEntryResults` / `sortNoteResults` order the lists the page draws, and the export bundle is built
from the same ordered list — the order is part of what is on screen, which `F-OI-001` already says
about exports ("导出跟随屏幕上的顺序"). The search's own list is left untouched: it is what the
agent ranking, the entry selection and the chat context were built from.

### 3. Notes reorder by title only

A note has no day and no stamp on hand, so "oldest first" cannot mean anything for one without a read
per note (`ADR-0020`). `sortNoteResults` therefore reorders only for `title`, and says so; the two
functions are separate because the two kinds of result are genuinely different.

The day an entry is read under is the day it declares, or its **bucket's** id when it declares none —
the same fallback the stream's own grouping uses. A second fallback here would sort a view by one
date and print the entry under another.

### 4. The dialog is where a view is described

The save dialog gains the two choices, so a view is still described in **one** place: its name, and
how its answers are read. Re-opening the dialog (the toolbar button that names the view) is how they
are edited, and the dialog opens with what the view already says.

That is the only place they can be set, on purpose: an inline control in the search toolbar would be
a second place to describe the same view, and a search that is not a view has no owner to decide
anything.

### 5. The list operation keeps everything a view says

Writing the tests for this found a real defect: `upsertSavedQuery` rebuilt each view from its name and
its query, so the order and the section size were **dropped by the act of saving them** — the view
looked right in the dialog and behaved like the default everywhere else. It now carries every field a
view has, and a regression test says why.

## Consequences

* `F-OE-014`'s named gap is closed except for "pinning a view somewhere else" (below).
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): `/?q=in:journal`
  opens newest-first with day sections (`9月14日 … 6月15日`); saving it as 「还没处理」 with 「旧的在前」
  and 「按月」 reorders it to `6月15日 → 9月14日` and regroups it into `2026年6月 / 2026年8月 / 2026年9月`;
  opening the same view from the rail reproduces only that order, and re-opening the dialog shows
  「旧的在前」 and 「按月」 already chosen.
* The dialog's controls are pills with `aria-pressed`, exactly one of each pair true — checked in a
  browser, including the 150ms colour transition that made an early screenshot look wrong.
* **Still open, and named**: pinning a view into the rail's own list (the other half of the doc's
  sentence), a **collation** decision for Chinese titles (today `localeCompare` on a machine without a
  Chinese collation is code-point order — the same comparison the notes list uses, so the two agree,
  and changing it belongs to a decision about sorting in general), and per-view *filters* beyond what
  the query already says.

## Alternatives considered

* **Put the controls in the search toolbar** (two segmented controls next to 「保存为视图」). The
  toolbar already carries five things, and an ad-hoc search has no view to write them to; the dialog
  is opened precisely when somebody is deciding what the view *is*.
* **Make `sort`/`group` required, with `document`/`day` written out.** Then every existing view in
  every workspace's config file would be silently rewritten by the next save, and "the default" would
  stop being expressible.
* **One `sort` for the whole page** (a workspace setting, next to `groupEntriesBy`). A view is a
  question somebody asks often; sharing one order between 「还没处理」 and a topic view is sharing a
  decision between two different readers of the same workspace.
* **Sort notes by their file time too.** It costs a read per note per view (`ADR-0020`), and the
  notes list is where "what did I touch last" belongs — it already has that switch.
* **Sort by `:CREATED:` for the whole list including notes.** The two lists are drawn in two sections
  on purpose (notes are whole documents), and a combined order would have to invent a position for a
  note relative to an entry.

## Compliance

* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — a view's order and section size
  round-trip through the configuration file, and values nobody recognises are dropped rather than
  repaired.
* `apps/web/src/features/journal-search/model/view-order.test.ts` — the default order is the search's
  own (the same array), oldest-first reads dates and clock times, by-title reads the entry's first
  written line, an entry with no day falls back to its bucket, and notes reorder only by title.
* `apps/web/src/features/journal-search/model/saved-queries.test.ts` — saving keeps every field the
  view has, and a view that asks for neither keeps neither key (the regression the browser round
  caught).
* `apps/web/src/features/journal-search/components/SaveQueryDialog.test.tsx` — the dialog opens with
  the view's own name, order and section size; what is chosen is what is handed back; defaults are
  what a search already does.
* `apps/web/src/pages/JournalPage.views.test.tsx` — two entries two months apart: a view saved with
  「旧的在前」 and 「按月」 draws them oldest first under `2026年3月` and `2026年4月`, while a view that
  says nothing keeps the workspace's own day sections and newest-first order.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, and
  the dialog screenshotted with its choices.
* `pnpm verify` — the whole gate.
