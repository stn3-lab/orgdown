# ADR-0134: A Plugin Can Ask to Be Woken

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the follow-through of the plugin review: **触发 + 命令注册 + 一个真示例**, `docs/architecture/plugin-architecture-review.md` §5.1 and §7)
* **Scope**: `apps/api` (`plugins/manifest.ts`, `plugins/run.ts`, `plugins/trigger.ts` (new), `plugins/handler.ts`, `server.ts`); `apps/web` (`shared/api/plugin-bridge.ts`, `features/plugins/model/plugin-runs.ts` (new), `model/run-plugin.ts` (new), `model/capture-loop.ts` (new), `model/with-capture-triggers.ts` (new), `store/plugin-store.ts` (new), `components/PluginCommands.tsx` (new), `components/PluginRunNotice.tsx` (new), `components/PluginsSection.tsx`, `app/providers/use-workspace-repositories.ts`); `packages/orgdown-core` (`journal/file.ts` → `localDayOf`); `examples/word-count/` (new); `F-DP-003` (US3/US4/US5), `F-CI-001` (capture); `ADR-0003` (a plugin is the user's own program), `ADR-0036` (the agent proposes, the program writes), `ADR-0065` (enabling is the user's answer), `ADR-0026` (new entries are written directly, changes are confirmed), `ADR-0125` (the boundary), `ADR-0002`

## Context

`ADR-0125`'s review answered the question the user asked — 评估插件架构的完成状态，是不是有些现有功能其实应该用插件来实现？ — with a boundary and a diagnosis. The boundary is five rings: kernel (text and identity), host (ports and capabilities), built-in features (the daily loop), declarative extensions (files the user writes), and plugin programs (programs the user installs), with four questions that place any capability. The diagnosis was that **the first gap is not a market but a trigger.** The host had three routes (`/plugins`, `/plugins/run`, `/plugins/enable`), no event, no command registration, and no per-plugin configuration, so a plugin could only live while somebody pressed a button. Everything the review then judged plugin-tier — a spaced-repetition scheduler, connectors, the more exotic importers, a transcription engine — needed the same missing thing before it could be written at all.

That review also named what would make this a platform, and it is what this record builds: **"触发 + 命令注册 + 一个真示例" 的最小片，验收三件事** — a plugin that runs by itself after a capture; the same plugin reachable from the command palette; and an example plugin that runs in CI, so the protocol is an executable specification rather than a document.

## Decision

### 1. A manifest says what wakes it, from a closed list

`triggers: ["capture", "command"]`, and nothing else. `capture` is a new entry landing in the journal, whatever surface wrote it. `command` is one row in the command palette. A manifest that names a word we do not know is refused, exactly as an unknown permission is: a trigger this host cannot honour is not a plugin it can run, and guessing what `schedule` meant would be inventing an interface on somebody else's behalf. A manifest with no `triggers` behaves as it did before, which is every plugin written against `ADR-0003`.

**A capture trigger must also declare `workspace:read`.** A capture hands the plugin the entry it woke for, and an entry is workspace text: `workspace:read` is the permission this application already has a name for. A plugin that asks to be woken by every capture and not to read one is a manifest that contradicts itself, and loading neither half is the honest answer — the alternative is a plugin that runs constantly and can never do anything, which is worse than a file that says so.

### 2. The host gains one route, and still writes nothing

`POST /plugins/trigger`, body `{ event: 'capture', entry: { id, day, content } }`. The host runs **every enabled plugin that declared that event**, one process each, in the order the list is in, with the timeout and the permission gate every other run has. One plugin failing is not the others failing: the answer is one outcome per plugin, `{ results: [{ id, name, result | error }] }`.

`writes` and `captures` come back as proposals, as they always have. The bridge never touches a file (`ADR-0036`), and a plugin is never handed anything it did not declare.

### 3. The application is what knows an event happened

The application wrote the entry, so the application is what tells the bridge — and it is what applies the answer. The seam for "a capture landed" is the journal repository, which every surface already goes through: one decorator (`withCaptureTriggers`) instead of six call sites in the composer, the capture window, a promotion, the calendar and the chat.

The entry an event carries is **the entry's own day**, taken from the moment it was written, not "today": the calendar writes an appointment into the day it is *about* (`ADR-0028`), and a plugin told the wrong day would be told something the file does not say. `localDayOf` is exported from the core for exactly this — the rule the writer used to choose the bucket, exposed so that a caller which has just written an entry does not have to read the file back to find out what it wrote.

### 4. What comes back is written by the application, and only the additions are

* **`captures` are written.** They are new entries, which `ADR-0026` says the application may write directly — through the ordinary journal writer, so the batch is the usual one `Cmd+Z`, and the plugin never touches a file.
* **`writes` are not.** They are changes to what somebody already wrote, and that is the thing that needs a person to say yes. The run records the paths, the row says `它请求修改：…（没有替你改）`, and nothing of theirs changes quietly.
* **An entry a plugin asked for does not wake the plugins again.** The writer the loop uses is the **undecorated** repository, so a plugin's proposal is a write but not an event. Without that rule, a plugin that always proposes a capture would keep the loop running forever — the one failure this design could have shipped.

### 5. A command is a row in the registry the application already has

A plugin that declares `command` contributes one command: id `plugin.<id>` (namespaced, so a plugin can never take an id from the application), title `插件：<name>` — the palette mixes what a plugin does with what the application does, and a user deciding whether to run something is entitled to know which of the two they are trusting — and searchable by both.

Running it runs the plugin over **the note in front**, when the plugin declared `workspace:read`. That is the point of a command in a writing application: 「字数统计」 is asked about what you are looking at, not about a file picked in a dialog. A plugin that declared no read gets no input, and says so if it wanted one.

### 6. Quiet where nobody asked, audible where they did

A capture-triggered run is the silent kind: the entry it wrote is in the timeline where entries live, and the settings list what ran and what each plugin asked for. Nothing pops up — a notice after every capture would be the application talking over the person using it, which is the opposite of 静默智能.

A run the user asked for answers where they asked for it: the settings row shows what came back, and a command's answer appears in one corner of the window (`PluginRunNotice`), because the palette closes the moment a command runs and the answer would otherwise have nowhere to land.

### 7. The example plugin is part of the repository, and the gate runs it

`examples/word-count` — a manifest, a program, a README — declares both triggers, reads the file it is given or the capture it woke for, counts the characters, and writes nothing. A test in `apps/api` copies it into a temporary workspace and runs it **through the host's own code paths** with a real child process, for both triggers: how the protocol becomes an executable specification, and how it stays one (`ADR-0125` §5.4).

## Consequences

* **Measured on the running application** (a real bridge with `ORGDOWN_WORKSPACE` pointing at a scratch workspace, the `demo` dataset in the window, `examples/word-count` plus one fixture plugin that proposes an entry):
  * the settings list both plugins with what they ask for — `捕捉之后自动跑`, `命令面板里一项`, `读取工作区文件`, `请求写入时间线` — and flipping the switches writes `.orgdown/plugins.json` = `{ "version": 1, "enabled": ["word-count", "turn-into-task"] }`;
  * the palette lists `插件：字数统计`, and running it with 间隔重复 open posts `POST /plugins/run {"id":"word-count","path":"notes/间隔重复.org"}` and answers `594 个字`;
  * writing one entry on the timeline posts `POST /plugins/trigger {"event":"capture","entry":{"id":"…","day":"2026-09-16","content":"周三把调研的结论写回报告 #技术调研"}}`; the settings then show **记下就是待办 · 转成了待办：… · 它请求写入时间线 1 条，已经替你写了 1 条** and **字数统计 · 刚记下的这条有 17 个字**, and the timeline holds that text **twice** — the entry the user typed and the task the plugin asked for, written by the application.
* **The platform has types now.** `orgdown-srs`, a connector, an importer and a transcription engine are all "a program that declares what wakes it, reads what it asked for, and proposes what it wants" — the same four sentences rather than four mechanisms.
* The plugin list and the runs are **session state**, and the settings say so (`这次打开期间自动运行过`): what a plugin *wrote* is in the timeline and stays there, and a log of what it *said* would be a second store for a thing nobody needs to keep (`ADR-0002`'s test, applied to a log).
* **Named, not hidden**: `onSchedule` (每天/每周一次) is **not** in this slice — a scheduler runs when nobody is looking, and it needs its own decision about what happens to a proposal nobody was there to see. Nor are per-plugin configuration (`F-DP-003` US3.4), version compatibility, uninstall, or a marketplace. And an entry a plugin asked for is written as a plain entry: the file does not yet say which plugin asked for it.

## Alternatives considered

* **A daemon or a scheduler in this slice.** Rejected and named above: it is the next thing, not this thing.
* **A separate permission for the capture's text** (`journal:read`). Rejected: an entry is workspace text, `workspace:read` already means exactly that, and a second name for the same thing is a second thing to explain before a switch.
* **Waking capture plugins with the entry's id and day but not its content.** Rejected: that is a plugin which runs on every capture and can never act, which reads as a broken plugin rather than as a manifest that asked for something contradictory.
* **Applying `writes` too, "since the user enabled the plugin".** Rejected: enabling is permission to be *asked* (`ADR-0065`), and history changing under somebody is the one thing this application never does quietly (`ADR-0026`, `ADR-0036`).
* **Letting a plugin's proposed entry wake the capture plugins in turn.** Rejected: it is a loop waiting for a plugin that always proposes something, and "a proposal is not an event" is a rule a person can hold in their head.
* **A plugin menu of its own** instead of registering commands. Rejected: the registry exists, the palette is where a user looks for something they cannot see, and a second menu would make plugin commands the ones nobody finds (`F-OE-002`).
* **A notice for capture-triggered runs too.** Rejected: that is the application interrupting, and what it would say is already in the timeline and in the settings.

## Compliance

* `apps/api/src/plugins/manifest.test.ts` — triggers are read; an unknown word is refused; `capture` without `workspace:read` is refused; a manifest that declares nothing keeps working.
* `apps/api/src/plugins/run.test.ts` — a capture goes to a woken plugin as `{ id, day, content }` and nothing else; a plugin without `workspace:read` is refused **before a process exists**.
* `apps/api/src/plugins/trigger.test.ts` — only enabled plugins that asked are woken; one failing plugin is reported beside the others; a workspace nobody configured wakes nobody, quietly.
* `apps/api/src/plugins/handler.test.ts`, `apps/api/src/server.test.ts` — the route: an event we do not have is a 400, an entry that says nothing is a 400, and no plugins (or no workspace) is an empty list rather than an error.
* `apps/api/src/plugins/example.test.ts` — `examples/word-count`, copied into a workspace and run for real: 15 characters of a file, an answer to a capture, and a sentence instead of a guess when it is given nothing.
* `apps/web/src/features/plugins/model/*.test.ts` — who a capture wakes; the loop writing what plugins asked for and counting it; a failed write counted by not being counted; a bridge that is not there recorded as a lost event; a run recording what it asked for without doing it.
* `apps/web/src/features/plugins/components/*.test.tsx` — the section listing triggers and showing a capture run with the number of entries that landed; a command registered and run over the note in front; the notice showing a command's answer and staying quiet for a capture.
* Measured on the running application: the numbers in Consequences, with the settings and the timeline screenshotted.
* `pnpm verify` — the whole gate.
