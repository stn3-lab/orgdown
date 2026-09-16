# ADR-0150: A Plugin May Refresh What It Produced

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the substrate `E7`/`E8` were waiting for)
* **Scope**: `apps/web` (`features/plugins/model/{plugin-outcomes,produced-files,run-plugin,
  apply-outcomes,capture-loop,schedule-loop}.ts`, `components/{PluginRunAnswer,PluginsSection}.tsx`,
  `app/providers/use-workspace-repositories.ts`, `entities/journal-entry/api/journal-repository.ts`
  is untouched); `examples/word-count/`; `F-DP-003`; `ADR-0036` (the application writes),
  `ADR-0140` (a plugin can produce a file), `ADR-0026` (additions are written, edits are confirmed),
  `ADR-0002` (the produced list is a note about files, never a second truth)

## Context

`ADR-0140` let a plugin **produce** a file, and stopped at the first one: a `creates` entry whose
path already exists is refused, so a plugin that keeps something up to date had to invent a new name
every time — the example plugin writes `journal/attachments/字数-2026-09-16.md`, and its README
explains the date as *"the promise, not an obstacle"*.

That wall is the first thing a **connector** runs into. A calendar mirrored into the workspace, a
page kept as a note, a report that follows a board: each is one file whose content changes, and none
of them can be written as "a new file every day" without turning the workspace into a pile of
dated copies. The review that reclassified connectors as plugins (`ADR-0125` §4) assumed this
existed; it did not.

The one thing a plugin may still not do is **change what somebody else wrote** — that is the rule
`ADR-0036` and `ADR-0140` exist to keep — so the question is not "may a plugin overwrite" but
**whose file is it**. The application writes every file a plugin asks for, so it can remember which
ones it wrote *for that plugin*.

## Decision

### 1. The application remembers what each plugin produced

`.orgdown/plugins/<id>/produced.json` — a list of workspace-relative paths, written by the
application when a `creates` entry lands, beside the workspace in the plugin's own folder (where
`config.json` and `last-run` already live). It is the application's memory, not the user's truth:
deleting it loses no knowledge, only the ability to refresh (`ADR-0002`'s test), and an unreadable
list reads as "nothing known" rather than as an error — which is the state every plugin was in
before this record.

Paths are **added, never removed**: a plugin that produced a file and finds it deleted by the user
gets the refusal it deserves from `creates` (`ADR-0140`), not a silent recreation.

### 2. A `write` to a path the plugin produced is applied; everything else is still a proposal

The rule in one sentence, in one place (`applyPluginResult`): *the application refreshes the files a
plugin produced, and reports the changes it asked for anywhere else.* An update goes through the
workspace's ordinary writer with the old text as its `before`, so it is one `Cmd+Z` — the same
promise every other write in this application makes — and a run that produces identical bytes is
not an edit at all.

### 3. A path may be asked for as both a creation and a write

That is what makes a plugin that keeps **one** file up to date not need to know whether the file is
there yet:

* the first run finds nothing, so the **create** lands;
* every run after that finds the file, so the create is refused and the **write** lands, because the
  plugin owns that path;
* a path somebody else wrote is neither replaced nor quietly rewritten: the create is refused and
  the write is reported.

A file the run just created is **not** also refreshed: the create wrote it, and the answer says one
thing about that path, not two.

### 4. The run's answer distinguishes three kinds of writing

The record carries the **paths** it created and the paths it refreshed (not only counts), because a
surface has to say which of the three happened for each path: an entry joined the timeline, a file
appeared, or a file of the plugin's own changed. `它请求修改：…（没有替你改）` is left for the paths
that were neither — the ones a person still has to decide about.

### 5. The example plugin demonstrates it

`examples/word-count` with `save` asks for **the same path twice**, as a `creates` entry and as a
`writes` entry, and its README explains the two halves. The dated filename is gone: keeping one file
current is what a derivative actually does.

## Consequences

* **Measured on the shipped application** (`pnpm --filter @orgdown/desktop dist`, the example plugin
  installed into a temporary workspace, `playwright._electron` driving the window, the file read from
  disk between runs — the desktop carrier *is* the folder):
  * run 1: `字数统计 11 words` and **`已经替它新建 1 个文件：journal/attachments/字数.md。`**; the
    file reads `# 字数 · 2026-09-16：11 words`, and
    `.orgdown/plugins/word-count/produced.json` is `[ "journal/attachments/字数.md" ]`;
  * the note is edited outside the application (11 → 17 words) and run 2 says
    **`已经替它更新 1 个它自己产出过的文件：journal/attachments/字数.md。`**, with the same one file
    now reading `17 words` — no second copy, and nothing of the user's touched.
  * in the same run the answer lists each path in exactly one clause: the refused-creation sentence
    it used to print beside a successful refresh is gone.
* **The platform's missing substrate is in place.** A connector, a derivative or a nightly report can
  now keep a file current without inventing a filename per run — which is what `E7` (the calendar
  subscription as a connector) and `E8` (importers as plugins) were waiting for, and what the
  example plugin was working around.
* **Nothing about trust changed**: `workspace:write` is still the permission, an existing path
  somebody else wrote is still refused, and the plugin still never writes — the application does,
  through its own writer and its own undo stack.
* **Named, not hidden**: no deletion of files a plugin produced (the user's folder, the user's act);
  no history of what a plugin produced beyond the current list (the runs are in the settings); no
  per-file permission and no "may write anywhere" mode (ownership is by *provenance*, not by
  pattern); and no automatic retry of a refused creation.

## Alternatives considered

* **A `replace: true` flag on `creates`.** Rejected for this slice: the plugin would be asserting
  ownership the application already knows, and a flag can be written by a plugin that produced
  nothing — the refusal would then have to check the record anyway. The record is the fact; the
  flag would be a second claim about it.
* **Letting a plugin write any file whose path it names** (the "plugins own what they say they own"
  reading). Rejected: it is exactly the rule `ADR-0036` and `ADR-0140` exist to keep, and the point
  of a workspace of plain text is that a program cannot quietly rewrite somebody's writing.
* **Remembering produced paths in the workspace's `config.json`.** Rejected: that file is the
  *application's settings*, rewritten whole on every change, and a list that lives there would be
  read as configuration; the plugin's own folder already holds the host's notes about it.
* **Keeping the dated filename and calling it the pattern.** Rejected: it is a workaround, it makes
  "the artifact" impossible to link to (the link changes every day), and it turns a workspace into a
  history of nearly identical files.
* **Applying `writes` when the file is missing** (treating a write as a create). Rejected: it would
  make `creates` redundant and blur the one protocol distinction that decides whether an existing
  file may be replaced — the path, not the ask.
* **Only counting creations and refreshes, not listing them.** Rejected: a single path asked for
  both ways makes counts ambiguous, and the sentence a person reads has to name the file anyway.

## Compliance

* `apps/web/src/features/plugins/model/produced-files.test.ts` — the list is written and read back,
  grows by union, writes nothing when nothing is new, and reads anything unreadable as "nothing
  known".
* `apps/web/src/features/plugins/model/run-plugin.test.ts` — a write to the plugin's own path is
  applied and reported as an update while a write to somebody else's path stays a proposal; a
  created path is remembered for the next run; the three kinds of writing are told apart in the
  record.
* `apps/web/src/features/plugins/model/{capture-loop,schedule-loop}.test.ts` — the same rule on the
  event paths, which is the point of applying it in one place.
* `apps/api/src/plugins/example.test.ts` — the example asks for one path as both a creation and a
  write, and the bridge proposes without writing (`ADR-0036`).
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/plugin-refresh-desktop.png`).
* `pnpm verify` — the whole gate.
