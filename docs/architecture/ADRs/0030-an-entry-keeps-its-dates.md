# ADR-0030: An Entry Keeps Its Dates, and the Tasks Inside It Inherit Them

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/document.ts`, `org/planning.ts`, `journal/file.ts`), `apps/web` (`entities/journal-entry`, `pages/TasksPage`, `features/task-views`), `F-TPM-001`

## Context

`F-TPM-001` asks for a date to be settable from the task list ("清单里就地改日期"),
and that request found a hole underneath it.

Org reads a planning line from **the line directly after a headline**, above any
property drawer:

```org
** 09:15 Write the report
   SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>
   :PROPERTIES:
   :ID: …
   :END:
   - [ ] collect the numbers
```

Three things followed from where that line sits, and all three were wrong:

1. **The structural parser did not look past it.** `readDrawer` looked at the
   first line of a heading's body only, so a heading with a planning line was
   reported as having no properties and no drawer.
2. **An entry with a date was therefore invisible.** A journal entry is
   recognised by its `:ID:`/`:CREATED:`/`:UPDATED:` drawer; that recognition
   failed, so an entry Emacs had dated was read as hand-written text and ignored
   by the whole application — its content, its tasks and its clocks included.
3. **An entry's tasks had no dates at all.** The task list reads an entry's
   *content*, which starts after the drawer. The one line that says when the work
   is planned and when it is due was outside everything the list could see, so a
   date set from a row could not be written anywhere Org would read it, and would
   not have been visible to the row that wrote it either.

## Decision

### 1. A planning line belongs to the heading, not to its content

`parseOrgDocument` reads the drawer past a planning line, and `JournalEntry`
carries the line as its own field (`planning`) rather than as the first line of
`content`. Content is what the user wrote; the planning line is where Org keeps
dates, and merging them would put a date on an entry's label and give two readers
of the same file two different first lines.

Rewriting an entry re-serialises both halves, so a date Emacs wrote survives
every edit this application makes. The write that sets one is a write to that
line alone (`setJournalEntryPlanning`), which is what keeps the file readable by
Emacs afterwards — a planning line put *after* the drawer would be plain text to
Org.

### 2. An entry's dates are inherited by the tasks written in it

A journal entry is the block a captured task lives in, exactly as a heading is
the block a checkbox lives under. A task that wrote its own planning line keeps
it; the rest inherit the entry's `SCHEDULED:`/`DEADLINE:`.

Without this rule the feature would be a lie: the date would be in the file, and
the list that wrote it would not show it.

### 3. The interface says which line it is about to change

A date is written where the file can hold it:

* a **headline task** owns its own planning line, in a note as much as in a
  journal;
* **anything written inside a journal entry** is dated by the entry, so changing
  it from one row changes what every sibling inherits.

The dialog says so, in words, before anything is written — that is the whole
reason the distinction is in the model instead of being hidden by the widget.
The date is never invented anywhere else: `SCHEDULED:` and `DEADLINE:` remain the
two words Org knows, and the calendar and the agenda read the same lines.

## Consequences

* An entry Emacs dated is now an entry: its tasks appear, its clocks appear, and
  its dates reach the agenda and the calendar.
* Setting a date from the task list writes one line in the file the task came
  from — above the drawer, where Org reads it — and is undoable like every other
  edit (`F-OE-016`).
* Two dates keep their own meanings (`ADR-0029`): 计划 is when the work comes
  round, 截止 is the promise, and a repeater already written is kept when a date
  moves because "every Friday" is a fact about the commitment.
* The dialog's block warning is the cost of not having a per-item date in a
  journal entry. A user who wants that writes the task as a headline; the
  feature does not silently reshape their file.

## Alternatives considered

* **Write the date into the entry's content** (as its first line). Rejected: Org
  would read it as text, so the agenda in Emacs would not see it — and this
  project's contract is that the file stays readable by Org.
* **Give every captured task its own heading.** Rejected: it would rewrite the
  journal's shape, and `ADR-0007`'s layout is what a week of captures actually
  looks like.
* **Keep dates out of the journal entirely** (only notes could have them).
  Rejected: the journal is where most tasks are captured; a date you cannot set
  on the thing you just wrote is the feature failing at its own first step.
* **Let the row edit the block silently.** Rejected: a user dating one checkbox
  and finding three rows moved would be right to call that a bug.

## Compliance

* `packages/orgdown-core` — `readDrawer` (planning line before the drawer),
  `JournalEntry.planning`, `setJournalEntryPlanning`, `org/planning.ts`
  (`planningOwner`, `planningOwnership`, `setPlanningEntry`, `setPlanningDate`).
* `apps/web` — `updatePlanning` on the repository, dates inherited in `tasks()`,
  `TaskDateDialog`, and the row's date menu on `/tasks`.
* `docs/product/zh-cn/features/F-TPM-001.md` — the list this changes.
* `ADR-0007` — unchanged: the bucket layout is the same; an entry simply carries
  the line Org has always allowed above its drawer.
