# ADR-0165: A Reminder Remembers What It Said

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D4`; `F-LR-003` US3.6)
* **Scope**: `apps/web` (`features/review-reminder/model/{review-reminder,reminder-memory}.ts`,
  `features/review-reminder/hooks/use-review-reminder.ts`,
  `features/agenda-reminders/components/ReminderNotice.tsx`);
  `F-LR-003` US3.6; `ADR-0002` (a nudge is not knowledge), `ADR-0158` (the
  precedent: memory parked beside the workspace), `ADR-0136` (`last-run`: the
  same shape for a plugin's turn), `ADR-0042` (what a reminder may claim)

## Context

`F-LR-003` US3.6 asks for a nudge into the weekly review, and the nudge exists:
the workspace names a day and an hour, and from that hour onward the corner
offers the week's review.

What it remembered was **this session**: a `Set` in a `useRef`. Two consequences,
both of them the user's problem rather than the rule's:

* **closing the window and opening it again the same evening asked again.** A
  person who steps away from their notes for ten minutes and comes back is asked
  the same question, on the same evening, however many times they do it. The
  notice even promised "关掉窗口就不再提醒", which was true only in the sense
  that the memory died with the window — the next window had no idea.
* **an evening nobody was there for was never mentioned.** The review is a
  weekly habit, and a Friday evening spent away from the computer is exactly the
  case a reminder is for; that occurrence simply vanished.

The backlog filed this as `D4`, with `D1` (`onSchedule`) as its dependency: the
answer must not be a daemon — nothing in this application runs while it is
closed (`ADR-0136` §1) — so the honest version is a reminder that **catches up
on the next look**.

## Decision

### 1. What has been said is written beside the workspace

`.orgdown/reminders.json`:

```json
{ "version": 1, "asked": { "review": "2026-09-18" } }
```

Beside the workspace rather than in it, like every file of this kind
(`ADR-0158`'s suggestions, `ADR-0136`'s `last-run`): **being reminded is not a
fact about the notes**, and deleting this file loses no word the user wrote — the
worst it costs is one nudge said twice (`ADR-0002`).

It is keyed by **kind**, so a second nudge can join without a second file and
without one writer dropping another's answer.

### 2. Written when it is shown, not when it is dismissed

Whether a notice that was on screen was *read* is not something this application
can know, and pretending otherwise is how a reminder turns into a pest. One
occurrence, said once.

### 3. The most recent moment is what is due, and it is at most a week old

`mostRecentDue` answers "today, if its hour has come; otherwise the same weekday
a week ago". That is what keeps a missed evening a sentence about *last week*
rather than about a month nobody remembers.

The rule, in full:

* nothing due → say nothing;
* the occurrence is **at or before what was already said** → say nothing (which is
  also what stops an older moment being dredged up after a newer one);
* **nothing has ever been said** and the occurrence is not today → say nothing:
  a workspace that has never been reminded has nothing to have missed, so turning
  the setting on cannot produce a complaint about last Friday;
* otherwise → say it, once, naming the day when it is behind us
  (`2026年9月15日 周二 的回顾还没做`, "那一周写下的东西还等着被读一遍——现在做也来得及。").

### 4. The notice stops claiming something it no longer does

The line under the buttons said "关掉窗口就不再提醒" for every nudge, and that was
already only half true: a settled-task nudge is still remembered for the session,
while a review occurrence is remembered for good. The review nudge now says
**"这一次说过就不再提"**, and the task nudge keeps the sentence that is true of
it.

## Consequences

* **Measured on the packaged `OrgDown.app`** with a real workspace folder and the
  schedule set to today's weekday at the current hour: the first window shows the
  nudge **and writes** `.orgdown/reminders.json` with
  `{"asked":{"review":"2026-09-16"}}`; a second window on the same evening shows
  **nothing**; and a schedule naming *yesterday* with a record from eight days
  before shows `2026年9月15日 周二 的回顾还没做 … 现在做也来得及。`
  (`/tmp/review-reminder-*.png`).
* **No daemon, and no operating-system notification**: the catch-up happens the
  next time the application is open, which is the only promise this application
  can keep (`ADR-0136` §1, `ADR-0042`).
* **The session set stays for the settled-task nudge** — out of scope here, and
  named rather than hidden: it repeats on the next launch, exactly as it did
  before this record.
* **`D4` is closed**, and the review reminder is now the first thing in this
  product that *remembers across windows without writing anything into the
  notes*.

## Alternatives considered

* **A daemon or an operating-system notification** so the nudge arrives while the
  application is closed. Rejected: `ADR-0136` §1 decided there is no daemon, and
  a notification permission is a different decision with its own trust story
  (`ReminderNotice`'s own comment says so).
* **Write the "asked" fact into the journal** (an entry, a drawer property).
  Rejected: being reminded is not a fact about the notes, and it would put a line
  in the user's own text that they never wrote (`ADR-0002`).
* **Store it on the machine rather than beside the workspace.** Rejected: the
  habit travels with the notes (`ADR-0158`'s reasoning), and this application has
  no per-machine setting carrier today.
* **Remember only the fact that a nudge was shown today, with no idea which
  occurrence.** Rejected: then a schedule edited to a different day, or a clock
  moved back, would either nag about a moment already dealt with or swallow a new
  one. The occurrence is the thing that was answered.
* **Never mention a missed evening** (keep the session memory and just fix the
  repeat). Rejected: it leaves the case a weekly reminder exists for — the
  evening you were not at your desk — unhandled.

## Compliance

* `apps/web/src/features/review-reminder/model/review-reminder.test.ts` — the
  occurrence is counted once, a moment older than what was said is not dredged
  up, a missed evening is offered once with the day named, and **nothing is
  missed before anything has ever been said**.
* `apps/web/src/features/review-reminder/model/reminder-memory.test.ts` —
  round-trip, other kinds kept, and every unreadable file read as "nothing said".
* `apps/web/src/features/review-reminder/components/ReviewReminderNotice.test.tsx`
  — the record is written **when the nudge is shown**, a second window over the
  same workspace says nothing, a missed evening is mentioned once, and the
  notice's own sentence matches the promise it can keep.
* Measured on the running application: the observations in Consequences,
  screenshotted, with `.orgdown/reminders.json` read from disk.
* `pnpm verify` — the whole gate.
