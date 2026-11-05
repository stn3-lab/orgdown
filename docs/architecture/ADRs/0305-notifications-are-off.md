# ADR-0305: Notifications Are Off While the Surface Settles

* **Status**: Accepted
* **Date**: 2026-11-01
* **Deciders**: OrgDown product owner and maintainers
* **Suspends**: `ADR-0042`, `ADR-0051`, `ADR-0165`
* **Scope**: `apps/web/src/shared/components/layouts/Layout.tsx`,
  `apps/web/src/features/agenda-reminders/`,
  `apps/web/src/features/review-reminder/`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/pages/WelcomePage.tsx`, notification probes and tests

## Context

The application can schedule two kinds of in-app reminder: a task or calendar
item that is due now, and a weekly or settled-task review. Both were mounted as
one global strip above the work card. The strip changed the page's vertical
rhythm, competed with the reminder-free composition being evaluated, and kept a
minute-by-minute scheduler running in the window.

The notification feature no longer earns that interruption while the product
surface is being simplified. This is a temporary product decision, not a claim
that deadlines, reviews or the underlying rules were wrong.

## Decision

### 1. The shell mounts no notification popup

`Layout` does not render `ReminderNotice`. No global strip, floating card,
badge, toast or other notification surface is created for a due task, an
upcoming calendar stamp or a review.

### 2. No reminder scheduler runs while notifications are off

The agenda and review reminder hooks are not mounted by the shell. Their
interval timers, repository reads and reminder-memory writes therefore do not
run in normal application use.

### 3. Reminder settings are not shown

The settings page does not offer review reminders, deadline lead reminders or
the due-item notice switch. Existing stored values remain readable by the
settings layer, so restoring the feature does not require a migration or
rewriting the workspace.

### 4. Dates remain content

Tasks still show their dates, overdue state and the selected deadline countdown
in the task surfaces. Those are facts about a task, not notifications. This ADR
removes the active interruption, not the information a reader opens a task list
to see.

### 5. The implementation stays reversible

The reminder modules, rules, tests and `.orgdown/reminders.json` format remain
in the repository. Existing `.orgdown/reminders.json` files are not deleted.
Turning the feature back on means mounting the notice and restoring its
settings; it does not mean rebuilding the domain logic.

## Consequences

* The work card starts directly below the window chrome again.
* No notification can cover the composer, a task row, a settings control or the
  compact navigation.
* The application performs no periodic reminder reads while the feature is off.
* Users cannot configure reminder timing from the interface until it returns.
* Deadline and review information remains available on the pages where the user
  asks for it.

## Alternatives considered

* **Keep the strip but default it to off.** Rejected: the strip still occupies
  layout space and leaves a notification setting where the product is trying to
  remove the notification model.
* **Hide only the visual component and leave the hooks mounted.** Rejected: the
  timers and memory writes would continue in the background, so "removed" would
  only mean "invisible".
* **Delete the reminder modules and stored data.** Rejected: the removal is
  explicitly temporary, and user-owned reminder memory must not be destroyed to
  change a surface.
* **Remove task dates and overdue labels too.** Rejected: those are content
  facts, not active notices. Removing them would make the task list less
  truthful.

## Compliance

* `Layout.tsx` imports and renders no reminder component.
* `SettingsSurface.tsx` offers no reminder controls.
* The settings schema still parses `reviewReminder`, `remindDueItems` and
  `deadlineWarningDays` for compatibility.
* `App.seed.test.tsx` checks that a seeded workspace with reminder-eligible
  content mounts no `提醒` surface.
* `scripts/visual-rhythm-probe.mjs` fails if `aside[aria-label="提醒"]` appears
  on any route.
