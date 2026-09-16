# ADR-0158: A Suggestion Outlives the Page, and the Application Asks by Itself

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `D3`; `F-IA-002`, `F-IA-003`'s
  "每次一问" note)
* **Scope**: `apps/web` (`features/ai-assist/model/suggestion-store.ts`,
  `pages/JournalPage.tsx`, `features/journal-settings/JournalSettingsDialog.tsx`,
  `shared/lib/settings/workspace-settings.ts`); `F-IA-002`; `ADR-0002` (the text
  is the truth), `ADR-0009` (conversations live beside the workspace), `ADR-0008`
  (the user's own agent), `ADR-0036` (an agent proposes, the program writes),
  `ADR-0136` (a scheduled plugin runs while the application is open),
  `ADR-0152` (a record beside the workspace, kept for a window)

## Context

The PRD's second design principle is the one this product is named after:
*"AI 助手……应在后台……对信息进行自动化的深层理解、分类、打标和关联……而无需用户主动、频繁地与
之通过显式界面交互"*. The backlog had this as `D3`, unrecorded: **"跨文档的模式发现与长期记忆现在
都是'每次一问'"**.

Tag suggestions were the clearest case of both halves being missing.

* **They only happened when the user did something.** A capture, or the
  `建议标签` row in an entry's menu. Material that arrived any other way — imported
  notes, files edited in Emacs, an entry whose capture-time call failed, everything
  written before the switch was turned on — was never considered.
* **They were forgotten.** The suggestions lived in the page's own state
  (`useState<Map<entryId, tags>>`), so a reload threw them away. The application
  had asked a question, got an answer, and kept it only as long as the tab it
  happened in. A suggestion the user had not got round to yet was gone by the
  time they came back to it.

By this point the machinery for the other half existed: `ADR-0136` had
established what "the application runs something on its own" means here — while
the window is open, never when nobody is there — and `ADR-0152` had established
where a record of that kind lives: beside the workspace, kept for a window,
deletable without losing a word of the user's.

## Decision

### 1. What was asked is remembered beside the workspace

`.orgdown/suggestions.json`: entry id → `{ tags, at }`. Read when the workspace
resolves and written whenever it changes, so the chips on an entry come from the
record as much as from the last call. Deleting the file loses no word of anyone's
writing (`ADR-0002`) — it is the one thing here that is *not* rebuildable, and
that is why it is written down at all: a suggestion is somebody's agent's answer,
not a derived view of the text.

The record is also what keeps the quiet pass from asking forever. A record is
"this was looked at", and **a record whose answer was nothing is a record like
any other**: without it, an entry with no sensible tags would be re-asked on every
tick. Records expire after thirty days, which lets material be considered again
later — the window `ADR-0152` uses for the same reason.

### 2. The application asks by itself, while it is open

`quietSuggestions`, off by default and **a switch of its own** — the capture
switch answers "may a capture be followed by a suggestion?", and this one answers
"may the application spend my agent on its own initiative?". They are different
promises, and a workspace that made the first did not make the second.

When it is on: once when the page is ready, and every thirty minutes for as long
as the window is open, take up to **three** entries that have **no record**, and
ask quietly. Three, because this spends somebody's own agent without being asked;
the entries, because reading the whole journal for a pass nobody asked for would
cost more than the answer is worth.

No window, no pass — the rule `ADR-0136` wrote for plugins, kept here — and
failures are silent, because an agent that is not installed is not an error the
user needs to see (`ADR-0008`).

### 3. Nothing is written into the user's text

The answers are chips on the entry, exactly as before: accepting one writes the
tag into the Org headline through the path that already existed, and dropping one
**keeps the record and loses the tag** — "not this one" is an answer too, and
asking again on the next tick would be the application arguing with the user
(`ADR-0036`: an agent proposes, the program writes when the user says so).

## Consequences

* **Measured in the packaged application** (real `OrgDown.app`, a folder holding
  one entry and a `.orgdown/suggestions.json` that remembered `会议` and `待跟进`
  for it, **with no agent installed at all**):
  * the timeline offers both chips — the memory is doing the work, not a call;
  * accepting `#会议` writes it into the user's own file
    (`** 01:00 09:00 和客户对了一遍需求 #会议`) and the record keeps only
    `待跟进`;
  * after a reload the row offers `#待跟进` only, and `#会议` is now the entry's
    own tag — the memory survived the page, and the accepted one did not come
    back.
* **The application can think while nobody is typing.** A suggestion is now
  something the workspace arrives with rather than something the user has to ask
  for, which is what the PRD's second principle asks for.
* **Named, not hidden**:
  * **The pass covers what the page has loaded** (the newest buckets): an
    unattended pass that walked the whole journal is a decision about time and
    tokens nobody has made, and this one says which entries it looked at by
    simply not looking at the others. Named in the setting's own sentence.
  * **One call per entry**, not a batch prompt: the existing prompt and its
    answer-parsing are used as they are, and a batch shape is a second prompt with
    a second failure mode (`F-IA-002` remains where that would be decided).
  * **No notification** when something was found: the chips are there next time
    the entry is looked at. Telling somebody about it is `D4`'s question, and the
    shell is what could tell them (`ADR-0012`).
  * **Nothing about this reaches the network by itself**: the call goes to the
    local service, which runs the agent the user installed (`ADR-0008`).

## Alternatives considered

* **Keep the suggestions in page state** and only add the quiet pass. Rejected:
  the pass would then produce suggestions that die with the tab — asking a
  question and forgetting the answer is the defect, not the trigger.
* **One switch for both triggers** (reusing `suggestTagsOnCapture`). Rejected: a
  capture-time suggestion is a reaction to something the user just did, while this
  one spends their agent unattended; turning on the first must not silently turn
  on the second.
* **Ask about everything without a record, in one pass.** Rejected: a first run on
  a large workspace would spend an evening of somebody's model without them
  asking for it. Three per pass, and the record means a pass never repeats itself.
* **Write the suggestion into the note as a comment or a `:TAGS:` draft.**
  Rejected: it puts a machine's guess into the user's text, which is exactly what
  `ADR-0036` separates — the program writes what the user accepted.
* **Store the record in the workspace's own settings file.** Rejected: settings
  are the user's decisions about the application; this is a record of what an
  agent said, and the two age differently (the record expires, a setting does
  not).

## Compliance

* `apps/web/src/features/ai-assist/model/suggestion-store.test.ts` — the record
  round-trips beside the workspace, expires after its window, reads a missing,
  broken or hand-edited file as "nothing was asked", and keeps a record whose
  answer was nothing.
* `apps/web/src/pages/JournalPage.tag-suggestions.test.tsx` — the unattended pass
  asks about an entry nobody has asked about and parks the answer in the record; an
  entry the record already knows is **not** asked about again (the bridge is not
  called) and its chips are on screen; and the capture switch being on does not
  turn the unattended pass on.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the switch
  defaults to off, is off when unreadable, and is independent of the capture one.
* Measured in the packaged application: the observations in Consequences,
  screenshotted (`/tmp/quiet-suggestions-chips.png`,
  `/tmp/quiet-suggestions-after.png`), with the accepted tag read out of the
  entry's file on disk.
* `pnpm verify` — the whole gate.
