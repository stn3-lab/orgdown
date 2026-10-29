# ADR-0124: A Task Opens in a Panel Beside the List

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`pages/TasksPage.tsx`,
  `features/task-views/components/{TaskPanel,TaskDateDialog}.tsx`,
  `features/time-tracking/components/ClockRecordsDialog.tsx`); `F-TPM-001`, `F-TPM-007`,
  `F-OE-005`; `ADR-0029` (planning dates), `ADR-0028` (clocks), `ADR-0030` (an entry keeps its
  dates), `ADR-0123` (the shell's two shapes)

## Context

A task row answers "what is left to do". Three things about a task cannot fit on one line, and
they were all behind the row's `⋯`: **日期…** (a dialog), **计时记录…** (another dialog), and
**打开源文件** (a navigation). The menu is correct for "act without leaving the list" — it is
the keyboard path (`Shift+F10`, the menu key, or the button) and it is where a command belongs
when opening a surface would cost more than the command.

What was wrong was the *other* half: **the task's own words did nothing when clicked.** The
one thing a row is about was inert, and the three things a person asks about a task before
deciding when to do it were behind a control that reads like a right-click. That is the same
dead end `ADR-0123` found in the hover-revealed controls, one surface over: an interface that
answers only the pointer that already knows.

Three facts made the panel the obvious answer rather than a new invention:

* The application already has this shape three times: the outline pane beside the writing
  (`ADR-0060`), the read-only column on a note (`ADR-0104`), and the chat dock (`F-IA-009`) —
  and `ADR-0123` gave every one of them a narrow-window form (a sheet).
* Everything the panel shows already exists: `TaskDateFields` was the body of the date dialog,
  `ClockRecords` was the body of the clock dialog. The panel is those two pieces and a link.
* The list our task lists are modelled on (Microsoft To Do, `F-TPM-001`) opens a pane for a
  task; the difference between "a pane" and "a dialog" is whether the list keeps standing,
  and keeping the list standing is exactly what someone deciding *when* to do something needs.

## Decision

### 1. The task's words are the way in

The row's text is a button: clicking it opens the panel, clicking it again (or `Esc`, or the
panel's own `✕`) puts it away, and `aria-expanded` says which. The checkbox, the clock, 我的一天
and the `⋯` menu keep their own jobs — a row now has one control per thing it can do, and the
one that was missing is the row itself.

### 2. The panel holds what a row cannot say

In order: the task's facts (keyword, priority, what the agenda says about the date, a repeat,
the time recorded so far), **日期** (the same fields the dialog shows, reading and writing
through the same `applyDate`: 计划/截止, the quick choices, the day picker, and the note that a
checkbox's dates live on the block it was written under — `ADR-0029`), **计时记录** (the same
interval list with the same two corrections — `ADR-0028`), and **打开源文件**.

It is not a second editor for the task's text. The text lives in the file and is edited there
(`ADR-0002`); a panel that rewrote it would be a second way to spell the same line, with its own
undo history and its own idea of what the task is.

### 3. It is a column where there is room and a sheet where there is not

At `lg` and above the panel is a 320px column on the right of the list, **sticky** with its own
scroll: the list beside it scrolls, and a panel that scrolled away with the row it was opened
from would be a panel you have to chase. Below `lg` it is a sheet, but the **work area's** sheet
rather than the window's: the 46px chrome and the phone's bar belong to the window (`ADR-0268`,
`ADR-0123`), so the sheet begins under the chrome and ends above the bar. `inset-0` put its own
header behind the chrome, which is where its close button sits.

The two reads happen when the panel opens — the planning line and the clock log — not for every
row, so a list of a hundred tasks pays for the panel nobody opened (the same rule the two
dialogs already followed).

### 4. The row menu stays

Both paths remain, and they are not the same path: the menu **acts without opening anything**
(change a date, fix a clock, jump to the file, then carry on down the list), and the panel
**shows** the same things while the list keeps standing. Removing the menu would make a date
change cost a click and a panel; removing the panel would leave the row's text inert again.
Both write through the same `applyDate` and the same clock writers, so they cannot drift.

## Consequences

* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset):
  at 1280 the panel is a 320px column at x = 960–1280 with the list column at 256–960, no
  horizontal overflow, and its sections read 日期 / 计时记录 / 来源; at 390×844 the same panel is
  a sheet from y = 46 to y = 788 — under the chrome, above the bar — and its close button is
  what the pointer reaches (`layer-probe`).
* Scrolling the list 488px leaves the panel at the top of the window (`panelTop 0`,
  `headerTop 0`): the panel does not scroll away with the row.
* The two dialogs are now thin wrappers around the two extracted pieces, so the `⋯` menu's
  tests are unchanged and the panel cannot show a different definition of a valid interval or
  a different set of date choices.
* **Named, not hidden**: the board's cards do not open the panel yet (they are drag sources
  first), and a task's text is still not editable in the panel.
* The dataset's own line no longer competes with the panel's header: it moved to the rail
  (`ADR-0267`), and `layer-probe` holds both the column and the sheet to that.

## Alternatives considered

* **Clicking the row opens the source file.** Fast, and it answers "where did this come from"
  only; the question people actually have in front of a task is when to do it and what it has
  already cost.
* **The panel as three buttons** (日期…, 计时记录…, 打开源文件) that open the two dialogs and the
  file. Rejected: that is the `⋯` menu laid out sideways, one click deeper, and it would cover
  the list to repeat what the menu already does.
* **A panel per row, drawn inline** (expanding the row into a form). Rejected: the list's
  rhythm is what makes it scannable, and an expanded row pushes every other task down; the
  date fields and the clock log are two sections, not a row's worth of height.
* **Making the row's text an editor** (click to rename in place). Rejected for the reason in
  decision 2 — and the file is the place that owns the text.
* **Removing the `⋯` menu** now that the panel exists. Rejected: see decision 4. Two paths
  that write through one writer are not two sources of truth.
* **A modal instead of a panel** (the obvious first implementation, and the one the app had).
  Rejected: a dialog hides the list you are deciding against, and this is the surface where
  the list *is* the context.

## Compliance

* `apps/web/src/pages/TasksPage.panel.test.tsx` — clicking a task's words opens the panel with
  日期 / 计时记录 / 来源; the dates are the dialog's own fields read from the file; the clock log
  is the interval the file records (`0:30`, and `已计 0:30` in the header); the row reports
  `aria-expanded`; the close button and `Escape` both put it away; and the row menu still
  carries its three commands.
* `apps/web/src/features/task-views/components/TaskDateDialog.test.tsx`,
  `apps/web/src/features/time-tracking/**` and `apps/web/src/pages/TasksPage.{dates,clocks}.test.tsx`
  — the dialogs still behave as they did, because the panel reuses their bodies rather than
  copying them.
* Measured on the running application: the numbers in Consequences, with the panel
  screenshotted at 1280 and at 390 (column and sheet).
* `pnpm verify` — the whole gate.
