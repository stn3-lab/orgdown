# ADR-0152: The Day Can Record Itself, and Only What You Confirm Is Written

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B4`; the product model's "自动记录" row)
* **Scope**: `packages/orgdown-core` (`workspace/activity.ts`, `workspace/settings.ts`),
  `apps/desktop` (`activity/recorder.ts`, `main.ts`), `apps/web`
  (`shared/lib/activity/recorded-activity.ts`, `features/time-tracking`,
  `features/journal-settings`, `pages/TasksPage.tsx`); `F-TPM-007` US4,
  `F-CI-004`; `ADR-0002` (plain text is the truth), `ADR-0007` (the day is a
  bucket), `ADR-0012` §5 and §7 (what may be looked at, and what "off" means),
  `ADR-0028` (`CLOCK:` lines are the time record), `ADR-0147` ("I forgot to start
  the clock"), `ADR-0150` (a file beside the workspace)

## Context

The product model has said since the beginning what automatic time tracking is
supposed to be, and it said it in one sentence: **"原始事件留在 `.orgdown/activity/`，只把用户确认的
区间写进文件，默认关闭"** (`product-model.md` §6, `F-TPM-007` US4). Three requirements
follow from it — the user can turn it on (`AC-US4.1`), the rule is defined
(`AC-US4.2`), and recorded stretches can be reviewed, confirmed, corrected or
discarded (`AC-US4.3`) — and none of them existed, because the mechanism behind
them was missing.

That mechanism arrived in pieces over this session. The shell can already ask who
is in front, with a deny list and a permission model around it (`ADR-0012` §5,
`capture/frontmost.ts`): the application identity, and on Linux a window title,
but never a screenshot or the contents of anything. The plugin host can already
run something on a schedule (`ADR-0136`) and keep its own files in the workspace
(`ADR-0135`, `ADR-0150`). And the clock has been a line of Org text since
`ADR-0028`: `CLOCK: [起]--[止] => H:MM`, read out of the files and written back
into them.

What was missing was the middle: a record of the day that the application can
read, and a place where a person turns part of it into a line of their own.

## Decision

### 1. Off unless the workspace asked for it, and off means nothing is sampled

`activityCapture` in `.orgdown/config.json`, read by one function
(`readActivityCapture`) that both halves import, defaulting to `false`: no file,
a file somebody broke by hand, or a value that is not a boolean all mean "no".

The rule is deliberately the opposite default from `contextCapture`, which is on.
A capture is an act somebody took — they pressed a key, in front of a window they
chose — while a record is a habit the application would be starting on their
behalf, all day, without anybody there. When the switch is on, **the shell says
so**: the tray tooltip carries `正在记录`, and the settings row prints what today's
record holds, read from the record itself rather than promised.

Off means nothing is sampled. Not sampled and thrown away, not sampled and
filtered: **"we looked and did not write" is a promise nobody can check**, and the
only promise worth making about a feature like this is the one the user can
verify by opening `.orgdown/activity/`.

### 2. A sample is an application identity, a moment, and whether the machine was idle

```json
{"at":"2026-09-16T02:00:00.000Z","app":"com.apple.dt.Xcode","idle":false}
```

One JSON object per line, in `.orgdown/activity/<YYYY-MM-DD>.jsonl` — the local
day, the same day the journal buckets use (`ADR-0007`). Nothing else is in it: no
window contents, no keystrokes, no screenshots, no clipboard, and no account of
what a person did inside a window. The window title joins the line **only where
the platform gives one without asking for more permission** (Linux; macOS would
need the Accessibility permission and this record is not worth that), and an
application the deny list protects is written as `{"app":null,"withheld":true}` —
the fact that it was refused, and nothing about what was refused.

`idle` is the machine having gone untouched for two minutes. It is not decoration:
without it, a stretch is credited to whatever happened to be in front while the
person was at lunch.

### 3. A line is written when it says something new, and every five minutes anyway

A sample is appended when the application changed, when the idle state changed,
or when five minutes have passed since the last line (`shouldRecordSample`).

The heartbeat is what keeps the two interesting claims distinguishable. Without
it, "still in Xcode" and "the application was closed" produce the same file — and
the reader would have to guess which it was. With it, a gap in the record is a
statement: three missed beats is an absence, and the stretch before it ends where
its last sample is rather than at the moment the file was read.

### 4. The raw record is material, and it expires

Thirty days (`ACTIVITY_KEEP_DAYS`), pruned by the recorder itself when it writes
the first line of a new day. Deleting is decided by a rule that only recognises
day names, so a name this rule did not write is never deleted by it — and
`readdir` failures, torn lines and hand edits are all read as "less record",
never as an error that stops the day.

The durable thing is what the user confirms: a `CLOCK:` line in their own file.
The raw log is the material that makes that possible, and material that is never
turned into anything is material that has stopped being useful.

### 5. What is offered is what nothing accounts for

The clock dialog (`计时记录…`, and the same list inside the task panel) grows a
section above its form: **机器记下的时段（今天）**, one row per stretch, with `用它`
and `不用`.

* A stretch is the same application, from one sample to the moment the record
  says something else; stretches under five minutes are not worth a time record,
  and idle or withheld samples end a stretch instead of joining one
  (`recordedSegments`).
* **A stretch any `CLOCK:` line already covers is not offered at all.** The day is
  answered for that time, and the raw record is not a second opinion about it.
  This is also what keeps the list self-cleaning: confirming a stretch removes it,
  with no extra state to keep in step.
* `用它` fills the *existing* "补" form (`ADR-0147`) with the two ends of the
  stretch. It is a suggestion, not a write: the user can correct either end, and
  the `CLOCK:` line is written by the same writer that has always written them
  (`ADR-0028`). Nothing about this feature writes into the workspace on its own.
* `不用` is remembered, in `.orgdown/activity/dismissed.json` — keyed by the
  stretch's first sample, which never moves, so the decision keeps meaning "not
  this one" while the stretch is still growing. Entries expire with the record.

### 6. The shell writes, the application reads, and one module describes the file

Only the shell can see another application, so the recorder is shell code; only
the workspace's text is the user's, so the reader is application code and the
writer it reaches is the clock's own. Both import the same description —
`packages/orgdown-core/src/workspace/activity.ts` — because a format with two
readers is a format with one description or two answers (`ADR-0002`).

A plugin is not the recorder: it cannot see the OS, and the capability belongs to
the host. What a plugin may do with the record — a scheduled run that reads the
day and proposes something — is a second step, and it belongs to the plugin input
the same way `config` does today (`ADR-0135`).

## Consequences

* **Measured in the packaged application** (real `OrgDown.app` driven by
  Playwright, a temp workspace with `activityCapture: true`):
  * with the switch on, the shell wrote its own first sample at launch —
    `{"at":"2026-09-16T08:02:41.480Z","app":"com.apple.loginwindow","idle":true}` —
    and the settings row read `今天已记下 1 段，最近一段 10:00–10:45（Xcode）。`;
  * a day holding `10:00–10:45` in `com.apple.dt.Xcode` is offered in the clock
    dialog as `10:00–10:45 · Xcode · 0:45` with `用它` / `不用`, and the task's
    own file **still held no `CLOCK:` line** — reading the day is not writing it;
  * `用它` filled the form with `2026-09-16T10:00` and `10:45`; saving wrote
    `CLOCK: [2026-09-16 Wed 10:00]--[2026-09-16 Wed 10:45] => 0:45` into that
    file (inside the task's own `:LOGBOOK:` drawer) and the row then read `0:45`;
  * reopening the dialog showed **no** recorded section: the stretch a `CLOCK:`
    line covers is not offered again;
  * turning the switch off wrote `"activityCapture": false` into
    `.orgdown/config.json`, the row said `现在是关着的：窗口里不会记录任何东西。`, and
    after deleting the day's file and waiting a whole tick (75s) **no file came
    back** — the switch is a promise the user can check by looking.
* **The probe caught a defect in the capture pipeline that was already there**:
  `parseBundleId` understood only `"CFBundleIdentifier"="…"`, while a current
  macOS answers `lsappinfo info -only bundleid` with `bundleID="…"`. Every context
  capture on this machine had been recording "nothing was learned" while the tool
  had answered — the first sample this feature wrote was `app: null` on a machine
  whose front application was known. Both spellings are read now, with the
  measured output as the test (`apps/desktop/src/capture/frontmost.test.ts`).
* **The day can be reconstructed** where it was not written down: "what did I
  actually do this afternoon" now has an answer that is not a guess, and
  `ADR-0147`'s "I forgot to start the clock" has a suggestion instead of an empty
  form.
* **Nothing about the record reaches the user's text by itself.** The workspace is
  still the user's writing plus the `CLOCK:` lines they confirmed; deleting
  `.orgdown/activity/` loses no statement from any file of theirs (`ADR-0002`).
* **Named, not hidden**:
  * **No window titles on macOS**: reading one needs the Accessibility
    permission, and this record does not ask for it. A macOS record says which
    application, not which document — so the app identity is the only key the
    stretch has.
  * **No mapping from an application to a task.** The dialog offers a stretch
    against *the task you opened*, because an application is not a task and
    guessing "Xcode means this ticket" is a rule about somebody's file that has
    not been written anywhere.
  * **No plugin access to the record yet** (§6): the input a scheduled run would
    read is a second step.
  * **Overlap is not resolved, only avoided**: the offer is dropped when
    something covers it, but nothing prevents two `CLOCK:` lines over the same
    minutes — the rule `ADR-0147` §3 wrote down stands.
  * Recording stops with the application: the shell is what samples, so a day
    recorded while the window was closed is a day with a gap in it, and the gap
    is readable as one.

## Alternatives considered

* **A line a minute.** Rejected: 1,440 lines saying the same thing, and the
  heartbeat gives the same information for a fifth of the file.
* **Change-only writes, no heartbeat.** Rejected: it cannot tell "still the same
  application" from "the recorder stopped", which is the difference between a
  three-hour stretch and a three-hour gap.
* **Store the record inside the workspace** (`journal/…` or a note). Rejected:
  it is a record of the machine rather than of the user's knowledge, it would show
  up in searches and exports as if it were writing, and `ADR-0002`'s test — what
  is lost if this file is deleted? — says it does not belong there.
* **Write the confirmed interval automatically** ("Xcode for 45 minutes ⇒ a
  clock"). Rejected: it is the opposite of what the product model decided, and it
  would put time into somebody's file that they never claimed. Confirmation is the
  feature, not friction around it.
* **Have a plugin do the sampling.** Rejected: a plugin cannot see the OS, and
  handing a plugin the ability to watch every application is a capability the
  host has not granted and should not.
* **Turn it on by default, like context capture.** Rejected: the two are not the
  same act (§1). A default nobody chose, running all day, is exactly the kind of
  thing this application has refused everywhere else.

## Compliance

* `packages/orgdown-core/src/workspace/activity.test.ts` — the sample's shape and
  round trip (including torn and hand-edited lines), when a line is worth writing
  (first, change, idle, heartbeat, unreadable clock), the fold into stretches
  (meeting ends, idle breaks, gaps, minimum length, withheld samples, titles, and
  the record that stopped), and the retention rule (only day names, only outside
  the window).
* `packages/orgdown-core/src/workspace/settings.test.ts` — `readActivityCapture`
  answers "no" for a missing file, a broken file and a non-boolean.
* `apps/desktop/src/activity/recorder.test.ts` — the moment becomes a sample (idle
  threshold, withheld look, title), the first line of a day is written, nothing
  changed means nothing written, the last sample is read from the **file** rather
  than from memory, a torn last line does not stop the record, and pruning deletes
  the days past the window and nothing else.
* `apps/web/src/shared/lib/activity/recorded-activity.test.ts` — the day is read
  through the carrier, dismissals are remembered and expire, a covered stretch is
  not offered, and the row's label and the settings sentence say what they can
  know.
* `apps/web/src/pages/TasksPage.test.tsx` — the clock dialog offers a stretch from
  the file, the task's own file still holds no `CLOCK:` line until it is
  confirmed, `用它` fills the form and saving writes the line, a covered stretch
  is not offered, and `不用` is written down.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the switch is off
  unless the workspace asked.
* `apps/desktop/src/capture/frontmost.test.ts` — the bundle identifier is read
  from both spellings `lsappinfo` answers with, including the one measured on a
  current macOS.
* Measured in the packaged application: the observations in Consequences, with
  screenshots (`/tmp/activity-offered.png`, `/tmp/activity-confirmed.png`,
  `/tmp/activity-settings.png`).
* `pnpm verify` — the whole gate.
