# ADR-0051: The Review Asks for a Time

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/lib/settings/review-reminder.ts`, `workspace-settings.ts`,
  `features/review-reminder/`, `features/agenda-reminders/components/ReminderNotice.tsx`,
  `features/journal-settings`, `pages/JournalPage`); `F-LR-003` US3.6, `F-IA-003`;
  `ADR-0002`, `ADR-0025`, `ADR-0042`

## Context

`F-IA-003` closes with a list of what it cannot do, and one entry names its own
reason: *定时回顾提醒（需要通知调度）*. The review itself has existed for a while
— the journal can review today or the week with the user's own agent, and the
answer can be kept as a note — but nothing ever *asks* for it. A feature that has
to be remembered is one that most people never use, and the PRD files the
missing piece as scheduling.

`ADR-0042` had already built the shape this needs: a rule over the files, a
minute-by-minute look, a notice in the corner, and nothing written down about
what was already said.

## Decision

### 1. The workspace names a day and an hour, or nothing

`reviewReminder: {weekday, hour} | null`, stored with the workspace because "I
review on Friday evening" is a habit about *these* notes. Off by default: a
product that cannot be told to stop reminding is one people stop listening to,
and unattended intelligence has to be asked for.

A value the settings layer cannot read means **off**, not a clamp: a nudge that
arrives on the wrong day is worse than one that does not arrive.

### 2. From that hour onward, once a day, once a session

The rule (`dueReviewOccurrence`) fires on the named weekday at or after the named
hour, and the occurrence is the **day**, not the moment. Someone who opens the
window at nine in the evening still gets the review they set for six: the subject
is the week, not the second. What has been shown is remembered in memory for the
session, because being reminded is not a fact about the notes (`ADR-0002`).

### 3. The nudge leads by address, not by reaching across pages

The notice is drawn by the shell, so it can appear on any page. Its button is a
link to `/timeline?review=week`, and the journal opens the week's review when it
sees that parameter — the same rule the page already follows for `?q=` and
`?section=` (`ADR-0025`). The parameter is cleared as soon as it is acted on, so
a reload, a bookmark or a back-navigation is not a second request to spend a
request on.

The alternative — a global "open the review dialog" signal — would be state that
lives nowhere in particular, and a page that cannot be linked to.

### 4. One notice at a time, and a promise outranks a habit

The corner holds either an agenda reminder or this nudge, never both: the
agenda's `DEADLINE:` today goes first, and the nudge that loses stays pending
until the deadline has been dealt with. Two cards stacked in the corner is a
product that talks over itself.

### 5. A finished task asks for one too, a week later

`F-LR-003` US3.2 wants a look back at what a task left behind. The fact it needs
is already written down: finishing a task stamps `CLOSED:` (`ADR-0041`), and a
day that far behind today is the whole condition (`completedTaskNudge`, a week by
default — the other number the PRD names, a month, is the setting for somebody
who wants less interruption).

It shares this corner and **this switch**: turning review reminders off means
off, not "except the ones about work I finished". One notice at a time, and the
order is: a deadline that is due, then a task that has settled, then the schedule
— the specific thing outranks the habit.

What the nudge leads to is a review of **the document the task lives in**, with
that document's neighbourhood offered as related material (`US3.5`). That is the
honest reading of "the notes, discussions and outcomes associated with it": they
are the documents the user's own tags and links put next to this one. Nothing new
is stored to make this work — `CLOSED:` was already in the file.

## Consequences

* The review has a moment, which is what it was missing: the habit can be set
  once and then happen.
* The notice component now serves two kinds of news, so the words and the button
  come from whichever subject is showing rather than from the component.
* The settings dialog gained a day and an hour. Both are plain selects, and every
  weekday is offered — a control with four of the seven would be the product
  deciding which evenings people review on.
* Still not built, and listed in `F-LR-003`: per-note review schedules, review
  tasks written into the task list, "on this day", related material offered at
  review time, and content preferences (which tags or folders to review).

## Alternatives considered

* **A missed nudge that catches up the next day.** Rejected for now: without
  storing whether a review happened — which `ADR-0002` discourages for a fact
  about being reminded — "you missed one" would be a guess.
* **An operating-system notification.** Rejected: that is the desktop shell's
  business, with its own permission, exactly as `ADR-0042` decided.
* **Putting the moment in the note.** Rejected: a habit is not user knowledge,
  and writing it into a file would make the schedule part of what people read.

## Compliance

* `apps/web/src/features/review-reminder/model/review-reminder.test.ts` — quiet
  until asked; fires on the day from the hour onward; quiet on every other day;
  one occurrence per day; said once; and it names its own address.
* `apps/web/src/features/review-reminder/components/ReviewReminderNotice.test.tsx`
  — the notice offers the week's review and links to it, is quiet when nothing
  was asked for, and says it once.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — a schedule
  round-trips, and one that cannot be read means off.
* `apps/web/src/pages/JournalPage.ai.test.tsx` — the address opens the week's
  review, with the period's own material.
* `apps/web/src/features/review/model/completed-task-review.test.ts` — the wait,
  the freshest first, the wait it was given, said once, a task the file never
  dated, and where it leads.
* `apps/web/src/features/review-reminder/components/ReviewReminderNotice.test.tsx`
  — a task finished a week ago is offered, and one finished two days ago is not.
* `apps/web/src/pages/JournalPage.review-neighbours.test.tsx` — the address
  reviews the task's own document, with its neighbourhood.
