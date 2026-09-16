# ADR-0042: The Agenda Says What Is Due Now

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/agenda-reminders`, the workspace settings, the
  shell's layout); `F-TPM-001` PFE6, `F-OI-006`; `ADR-0002`, `ADR-0029`,
  `ADR-0012`

## Context

`F-TPM-001` lists reminders among the things a task list owes a user, and says
why they had not been built: *提醒（需要通知调度，本机目前没有）*. The product
model frames the same gap as Org's `org-deadline-warning-days` — a deadline
should be visible *before* it bites — and Stage D files it as 「应用内提醒」.

Everything a reminder needs is already in the files: a `DEADLINE:` is a day, an
appointment is a time, and the task list already groups by 逾期 / 今天 / 明天 /
未来七天. What was missing is the act of *saying* it, and the reason to be careful
about that act is written down in this very product model: intelligence here is
not supposed to nag. A reminder that fires for everything within two weeks is a
reminder people learn to dismiss without reading.

## Decision

### 1. It is about now: today's deadlines, and the next ten minutes

Two things are said, and nothing else:

* a task whose `DEADLINE:` is **today or already past**, and which is not done;
* an appointment written for today whose start is within ten minutes, or which
  started less than five minutes ago.

A `SCHEDULED:` day is *not* announced. It says when somebody meant to start, and
Org's own manual is emphatic that this is not an appointment (`ADR-0029`) —
turning it into a nudge would make this product the meeting planner that record
refuses to be.

### 2. One at a time, and only once

The rules return everything worth saying, ranked; the interface shows the first
thing it has not shown yet, in the corner of the window. Dismissing it — or
following it — remembers it **for this session only**, by id.

Nothing is stored (`ADR-0002`): closing the window forgets. That is the honest
behaviour for a notice about the present moment, and it means a reminder cannot
become a second, invisible record of what somebody was told. The cost is
stated rather than hidden: reopening the app may say the same true thing again.

### 3. In the app, never through the operating system

The notice is drawn by the shell's layout, so it belongs to the window rather
than to a page, and it is plain DOM — no `Notification`, no permissions, no
background scheduling. An operating-system notification is the desktop shell's
business, with its own permission and its own settings (`ADR-0011`), and a web
page that popped one up would be asking for trust it has not been given.

### 4. It can be turned off, and that is a real answer

`remindDueItems` in the workspace settings, on by default — knowing that today is
the day is what a task list is for — and one checkbox in 设置 → 捕获 to stop it.
A product that cannot be told to stop reminding is one people stop keeping
promises in.

## Consequences

* Deadlines stop being something the user has to go and look for, without the
  product becoming a notification centre.
* The reminder is derived from the same parsing everything else uses (`extractTasks`
  and `calendarStamps`), so it cannot disagree with the task list about what is
  due — the model is a pure function over those facts and is tested as one.
* Because nothing is stored, "I already dismissed that" does not survive a
  restart, and two windows of the same workspace each keep their own memory. Both
  are consequences of the same decision, and both are visible rather than
  surprising.
* ~~Org's warning window~~ **Built next**, and deliberately as a *list* change
  rather than a notice: `deadlineWarningDays` (Org's own default, fourteen) makes
  the task list write 「还有 N 天」 beside a deadline that is inside it, and `0`
  turns the countdown off. The reminder above still says nothing until the day
  arrives — the two are separate decisions, which is why they were separate
  changes.
* What is **not** built: per-item "remind me at…", reminders while the
  application is closed (which is the shell's, not the page's), and any reminder
  for a `SCHEDULED:` day. The settings row and the feature document list them.

## Alternatives considered

* **Operating-system notifications first.** Rejected: it needs a permission, it
  is the shell's surface rather than the page's, and it would make the first
  version of reminders something that pops up over other applications — the most
  intrusive version of the least important message.
* **Store what was dismissed, so nothing is ever said twice.** Rejected: it is a
  second store of facts about the user that the files do not have, and the thing
  it prevents — hearing a true sentence twice after reopening the app — is the
  smaller annoyance.
* **Announce everything inside the warning window.** Rejected: the model's own
  table already calls the grouped list 「部分」 for exactly this, and a notice for
  a promise due in twelve days is noise wearing the clothes of care.
* **A badge somewhere instead of a notice.** Rejected as the *whole* answer: a
  badge is a thing to go and look at, which is what the task list already is.
  (A badge might still be worth adding later; it is not a reminder.)
* **Implement Org's `org-deadline-warning-days` now.** Deferred deliberately:
  the warning window changes what the *list* shows (a 临近 group or marker), and
  that is a task-list decision, not a reminder. This record keeps the reminder
  narrow so the two do not arrive at once.

## Compliance

* `apps/web/src/features/agenda-reminders/model/reminders.ts` — `dueReminders`
  and `nextReminder`: the rules, as a pure function over tasks, stamps and a
  moment.
* `apps/web/src/features/agenda-reminders/hooks/use-agenda-reminders.ts` — the
  minute tick, the session's memory of what was said, the setting.
* `apps/web/src/features/agenda-reminders/components/ReminderNotice.tsx` — the
  notice, drawn by `shared/components/layouts/Layout` so it belongs to the window.
* `apps/web/src/shared/lib/settings/workspace-settings.ts` — `remindDueItems`.
