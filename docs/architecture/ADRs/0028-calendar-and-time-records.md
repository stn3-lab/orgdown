# ADR-0028: The Calendar and the Time Records Sit on Timestamps the Files Already Have

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (timestamps, `LOGBOOK` clock lines), `apps/web` (calendar views, clock controls), `apps/api` (calendar connectors), plugin host (`F-DP-003`); `F-OI-006`, `F-TPM-007`, `F-TPM-001`, `F-TPM-004`

## Context

Two requests that look separate are one thing:

* `F-OI-006` asks for two-way sync with Google/Outlook/Apple calendars;
* `F-TPM-007` asks for clock in/out with `:LOGBOOK:` compatibility, totals per
  task and subtree, and an *optional* automatic tracker.

Both are about time, and the workspace already records time: `SCHEDULED:`,
`DEADLINE:`, plain timestamps, and — in Org's own vocabulary — clock lines. Org
has been doing this for decades: a clock runs against a task, the interval is
written into the task's `LOGBOOK` drawer, totals roll up the subtree, and a clock
left running across a break is *resolved* rather than silently closed (R21).

ActivityWatch is the reference for the other half. It watches the active window,
its title, browser tabs and edited files; it is local-first and says so ("you are
by default the sole owner of your data"); and it keeps the **raw** stream at full
resolution, because a summary can only answer the question it was built for
(R22). Its stated motivation is distrust of cloud quantified-self services.

The product model previously said "议程不做日历". The maintainer has decided the
calendar is in scope. This record says how, so that two features do not become a
second source of truth (`ADR-0002`).

## Decision

1. **A calendar is a view, not a store.** Month/week/day views are derived from
   what the workspace holds — `SCHEDULED:`, `DEADLINE:`, timestamps that carry
   times (`<2026-09-14 Mon 09:30-10:30>`) — plus events imported from outside.
   Nothing about a day is stored separately from the files that mention it.
2. **One surface answers two questions**: what is *planned* (the agenda's
   timestamps) and what *happened* (the clock lines). That is what makes a
   calendar useful for review rather than only for scheduling.
3. **Clocking is written the way Org writes it**: `CLOCK: [start]--[end] => H:MM`
   inside the entry's `LOGBOOK:` drawer. One clock at a time — starting a second
   stops the first (`F-TPM-007` AC1.3) — and durations are derived, never stored
   twice. A clock that ran across a gap is **asked about**, not silently closed.
4. **The raw activity stream does not go into the notes.** A plugin may watch
   windows, tabs and files, but it keeps its raw events **beside** the workspace
   (`.orgdown/activity/`, like the conversation history in `ADR-0009`) and writes
   into the file only what the user accepts as a record: a clock interval, or a
   confirmed summary. Automatic recording is off by default, opted into per
   workspace, and visible while it runs — the same discipline as the clipboard
   rule in `ADR-0012` §7.
5. **Imported events carry their identity** (`:CALENDAR_UID:`) so a round trip
   updates an entry instead of duplicating it, and entries the application owns
   keep their `:ID:`. A conflict between the file and the calendar is surfaced
   for the user to settle, never merged silently (`F-OI-006` AC3).
6. **Nothing here changes the text contract.** If the calendar, the connectors
   and the plugin are all removed, the files still read as Org — with the clock
   lines still in them.

## Consequences

* New views and controls: month/week/day, an "in progress" indicator showing the
  task and elapsed time (`F-TPM-007` AC1.5), and a review surface that reads
  clock lines by day or week.
* Reports per project or tag are derived from the same lines, so `F-TPM-007`'s
  distribution charts need no extra storage.
* Automatic recording waits for the plugin host (`F-DP-003`). Until then the only
  clock is the one the user starts.
* Keeping the raw stream beside the workspace means a later question ("what was I
  actually doing at 15:00 last Tuesday?") can be answered again, without the
  timeline carrying machine chatter the user never wrote.
* Calendar connectors join the provider work already queued for `F-OI-003`; the
  first one can be a read-only ICS feed, which needs no OAuth.

## Alternatives considered

* **A sidecar time database.** Rejected: a second source of truth for a fact the
  files can hold, and it would be wrong for every clock Emacs records.
* **Store only summaries** (per hour, per app). Rejected on ActivityWatch's own
  argument (R22): a summary can only answer the question it was built for. We
  keep the raw stream — beside the workspace, not inside the notes.
* **Write every window switch into the timeline.** Rejected: the timeline is what
  the user wrote (`ADR-0025`); machine chatter would bury it.
* **Keep "no calendar".** Rejected by the maintainer; the timestamps are already
  in the files, and pushing scheduling to another app splits the loop in half.
* **Merge sync conflicts silently.** Rejected: the file is the truth, and a
  conflict is information about the user's day.

## Compliance

* `docs/product/zh-cn/product-model.md` — the agenda/calendar split.
* `docs/product/zh-cn/features/F-TPM-007.md` and `F-OI-006.md` — the feature
  documents this record implements.
* `packages/orgdown-core` — clock lines and timestamp ranges: `org/clock.ts`
  (`formatClockStamp`, `parseClockStamp`, `readClockIntervals`, `taskClockRange`,
  `clockIn`, `clockOut`, `closeClockAt`, `discardClock`, `writeClockInterval`).
* `apps/web` — the in-progress indicator and the clock controls on the task list
  and board are in place (`features/time-tracking`); the calendar is at
  `/calendar` in three scales — month, week, day — drawn from the same task
  dates and clock lines by `features/calendar` (`F-OI-006`). What remains of
  this record's consequences is automatic recording (the plugin host) and the
  calendar connectors behind the provider interface.
* `apps/api` — calendar connectors, behind the provider interface (`F-OI-003`).
