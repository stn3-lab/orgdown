# ADR-0014: A Repeating Task Moves In Place, and Is Never Marked Done

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-TPM-005` (recurring tasks), `F-TPM-001` (the task view), refines
  ADR-0002

## Context

`F-TPM-005` describes recurring tasks in the language of a task database: a
"master" that holds a rule, instances generated ahead of time by a scheduler, an
end condition, a look-ahead window. None of that exists here, and ADR-0002 says
why: the markdown of a task is a line somebody wrote in a file, and the task list
is a view over it. There is no task table to hang a master on, and no background
worker in the local-first, browser-and-file model.

Org already has a way to write this, and it lives in the timestamp:

```org
* TODO Water the plants
  DEADLINE: <2026-08-24 Mon +1w>
```

`+1w` is the user's own statement that this comes back every week. What was
missing is what happens when the task is ticked: the view showed the repeater as
a decoration (`重复 +1w`) and then moved the task to the finished list like any
other, which loses the thing the user asked for.

## Decision

**Ticking a repeating task moves its date to the next occurrence, and leaves the
task open.** One timestamp, one day, no new lines.

* **The day moves; nothing else does.** The time of day, the weekday name, the
  repeater, the priority, the indentation and the rest of the line stay byte for
  byte. `rescheduleTask` returns the input string itself when it moves nothing.
* **Only the task that owns the planning line repeats.** A `DEADLINE:` on a
  headline belongs to that headline; a checkbox under it inherits it for display,
  and ticking the checkbox does not reschedule the block.
* **`+` counts from the written date, `++` and `.+` count from today.** A weekly
  task left for three weeks is still weekly; a task written `++1d` that was
  missed ten times is due tomorrow. This is Org's rule, and it is the difference
  the three repeaters exist to express in the first place.
* **A repeating task is never finished.** There is no per-cycle done record,
  because the model has nowhere to put one: a done line is hidden from the lists,
  so marking the task done would make the next occurrence invisible — the exact
  opposite of repeating. The task stays where it is, with a later date, which is
  also what Microsoft To Do shows when a repeating task is ticked.
* **The write is an ordinary content edit.** It goes through the same
  repository, the same undo history and the same workspace signal as a checkbox
  toggle.

## Consequences

### Positive

* A repeating task behaves the way the file says it behaves, in Org as well as
  here: `+1w` in Emacs and `+1w` in OrgDown now mean the same thing.
* No scheduler, no look-ahead window, no duplicate instances to reconcile. The
  next occurrence is the same line with a different day, so there is nothing to
  garbage-collect and nothing to get out of sync with the file.
* Late work does not drift: `+` keeps its rhythm instead of sliding a week each
  time somebody was busy.

### Negative

* Ticking a repeating task does not check its box, which reads as "nothing
  happened" until the date in the row is looked at. The feedback is the new date
  and the section it moves to, not a checkmark.
* There is no history of which cycles were done. A user who wants "每周复盘" to
  leave a record of every week has to keep that record themselves.
* `++1m` and `+1m` from the 31st clamp to the end of a short month and settle
  there; the weekday name written by the user is not recomputed, so a monthly
  task can carry a stale day name. Both are Org's behaviour, and both are
  visible in the file rather than hidden.
* `F-TPM-005`'s rule builder, end conditions and calendar instances remain
  unbuilt. What is implemented is the part that lives in plain text.

## Alternatives considered

* **Mark it done and create the next occurrence as a new line** (what Microsoft
  To Do does). Rejected for now: it writes content the user did not write, every
  cycle grows the file, and the copy has to decide which properties travel with
  it. It is also the point at which a task list stops being a view — and that
  trade-off deserves its own record rather than being smuggled in here.
* **Flip the keyword to `DONE` and move the date** (Org's literal behaviour for
  `+1w`). Rejected: our lists hide finished tasks, so a repeating task would
  vanish into "已完成" and need reopening every cycle to come back.
* **Pre-generate instances with a scheduler.** Rejected: it contradicts ADR-0002
  (a rebuildable index, not a second store) and it needs a running process,
  which a local-first browser app does not have.
* **Store the recurrence rule in a properties drawer instead of the timestamp.**
  Rejected: the repeater is already Org's spelling of this, Emacs understands
  it, and a second spelling would mean two sources for one fact.

## Compliance

* `rescheduleTask` may change exactly one line: the planning line directly under
  the task's headline. Everything else in the content must come back identical,
  and a corpus test asserts it over all 349 fixtures.
* A task without a repeater must produce no write at all — not an equal string,
  the same string, so the repository records no undo entry.
* The task view may not reschedule a checkbox or a step; only the headline that
  carries the timestamp owns it.
