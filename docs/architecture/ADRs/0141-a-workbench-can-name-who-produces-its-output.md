# ADR-0141: A Workbench Can Name Who Produces Its Output

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the second half of the backlog's `C1` — 非笔记类的产出物)
* **Scope**: `packages/orgdown-core` (`notes/file.ts`: `#+OUTPUT_BY:`);
  `apps/web` (`entities/note/api/note-repository.ts`,
  `features/clusters/model/cluster-output.ts`, `pages/ClusterBoardPage.tsx`,
  `features/plugins/components/PluginRunAnswer.tsx`, `components/PluginRunNotice.tsx`);
  `F-OE-013`, `F-DP-003`; `ADR-0132` (the board names its output), `ADR-0140` (a plugin
  can produce a file), `ADR-0134` (triggers and the run record), `ADR-0135`
  (configuration), `ADR-0026` (additions are written), `ADR-0036` (the program writes)

## Context

`ADR-0132` gave a workbench a way to say what it is for: `#+OUTPUT: <标题>` in the board's own
preamble, with the name resolving to a note the same way every other title does. `ADR-0140` then
let a plugin **produce a file**. The two do not meet yet: the board can name a deck, a script or a
video, and every board still offers exactly one way to make it — the agent pass that writes a note.

The product sentence this half of `C1` answers is the one the workbench was designed around:
*"最终输出一个产出物（第一步先做还是一个新的 note，未来可能被插件扩展成视频之类的）"*. A video is
not a note, and it is not written by an agent prompt either: it is a file some program on this
machine makes. So the board needs one more thing to say — **who produces it** — and the answer has
to be a *name in the file*, because that is the only thing that survives an uninstall, a new
machine, or a person editing the board in Emacs (`ADR-0002`).

## Decision

### 1. One more line in the board's preamble: `#+OUTPUT_BY: <插件 id>`

```
#+TITLE: 技术调研
#+OUTPUT: 调研短片
#+OUTPUT_BY: storyboard
```

The value is a **plugin id**, written and read exactly as `#+STATUS:`, `#+AUDIENCE:` and
`#+OUTPUT:` are (`ADR-0027`, `ADR-0132`): a keyword in the note's preamble, owned by
`packages/orgdown-core` (`readNoteOutputBy`, `setNoteOutputBy`), queryable with `prop:OUTPUT_BY=…`,
and writable by hand. No new store, no registry, no id this application invents.

**Absence is the agent pass.** A board with `#+OUTPUT:` and no `#+OUTPUT_BY:` is the board
`ADR-0130` and `ADR-0132` describe: the output is the note the title resolves to, and the agent
pass writes it. That is why the model reads a missing line as `null` rather than as a special word
— the default is not a plugin, and naming one is the exception somebody typed.

### 2. What a producer makes is a file of its own (`ADR-0140`), not the note

A producer produces through `creates`: the application writes the file, undoably, and refuses a
path that is already there. The board's `#+OUTPUT:` note is therefore **still the person's text** —
the produced artifact is a separate file that the board's output name describes. Nothing is stored
twice: the file says *which plugin*, the plugin says *which file*, and neither of those facts is
copied into the other's place.

### 3. The board offers the producer instead of the agent pass

One action, whichever the file names:

* no producer → 「让 agent 编排一遍」 (unchanged, `ADR-0130`);
* a producer that is installed and switched on → 「让「字数统计」产一遍」;
* a producer that is installed but switched off, not installed at all, or a list that could not be
  read → **no button**, and the row says which of those three it is
  (`由「字数统计」产出 · 还没启用` / `由 word-count 产出 · 这台机器上没装` /
  `由 word-count 产出 · 插件清单没读到`).

**No falling back.** A board whose file names a plugin never quietly runs the agent pass instead:
the user asked for the thing the file says, and doing something else under the same button is how
an interface lies. Neither does the absence of a plugin erase the line — uninstalling is not a
reason to lose a decision, and re-installing finds it again.

### 4. It runs over the board, through the ordinary run path

The plugin is run with `runPluginNow(plugin, 'manual', { path: <board> }, …)` — the same seam the
settings' 运行 button and the command palette use (`ADR-0134`). The board is the file it reads,
because the board is what holds the materials (`ADR-0132` §1): a plugin asked to make this
workbench's output must see this workbench. Permissions are unchanged: `workspace:read` for the
path, `workspace:write` for the file it asks for (`ADR-0140` §1).

### 5. The answer is shown where the run was asked for

The output row reports what happened, in the same sentences the corner notice uses — the wording
moved into one component (`PluginRunAnswer`) so the two surfaces cannot drift: what it said, how
many entries the application wrote for it, which files it asked for and which of them were actually
created, and which changes it asked for that were **not** applied (`ADR-0036`).

### 6. Choosing a producer is one select, and the empty option is the absence

The row's `谁产它` is a select listing `agent 编排` plus the installed plugins; choosing
`agent 编排` removes the line. Same shape as 收到（哪一节）(`ADR-0131`): one choice out of a list the
file already defines. A producer the file names and this machine does not have stays listed as
`word-count（没装）`, so opening the control never looks like the line was never written.

## Consequences

* **Measured on the running application** (a real bridge, `examples/word-count` installed with
  `{"unit":"words","save":"journal/attachments"}`, the demo dataset in the window):
  * the row before: `产出物 技术调研报告 换个名字 谁产它 …`, header action
    `让 agent 编排一遍`;
  * after choosing 字数统计 in 谁产它: `产出物 技术调研报告 **由「字数统计」产出** …`, header
    action `让「字数统计」产一遍`;
  * pressing it: `167 words` and **`已经替它新建 1 个文件：journal/attachments/字数-2026-09-16.md`**;
  * pressing it again the same day: `它请求新建：journal/attachments/字数-2026-09-16.md（没有替你建：
    已经有一个同名的了）` — the refusal is the evidence that the first file exists (`ADR-0140` §3);
  * a reload finds `由「字数统计」产出` again, so the choice is in the board's file and not in the
    tab; clearing the select brings `让 agent 编排一遍` back;
  * with the plugin list unreachable (the bridge's `/plugins` refused): the row reads
    `由「word-count」产出 · 插件清单没读到` and **no** action button is offered.
* **A workbench can now be for something that is not a note.** That closes `C1`: the plugin can
  produce a file (`ADR-0140`), and the board can name which plugin produces it (here). What remains
  of the output story is named below rather than implied.
* The note the output name resolves to keeps its old meaning — it is where a *person* (or the agent
  pass) writes. A board that names a plugin does not have to have such a note at all, and the canvas
  card says so: 「由「字数统计」产出一个文件；这里的笔记还是你自己写。」
* **Named, not hidden**: no binary artifact and no transport for bytes (`ADR-0140` §5); no listing of
  what a producer has produced so far (a produced file is a file in the workspace, and the run's
  answer says which one — a list would be a second index over the folder); no per-producer
  configuration or arguments on this row (the plugin's own `config.json` is that, `ADR-0135`); no
  "produce it on a schedule" (a scheduled plugin runs itself, `ADR-0136`, and the board is not a
  scheduler); no check that the produced file is what the output name says.

## Alternatives considered

* **A `kind:` field on `#+OUTPUT:`** (e.g. `#+OUTPUT: 短片 (video)`) or a separate
  `#+OUTPUT_KIND:`. Rejected for this slice: "what kind of thing is it" is a taxonomy this product
  has no reading for yet, and the *producer* already implies it better than a word — the file says
  which program makes it, and that program knows what it makes. A `kind` that nothing interprets is
  a field that will be wrong the first time two plugins make different things.
* **A workspace-level "output plugins" preference.** Rejected: which plugin makes *this* workbench's
  output is a fact about this workbench, and a global default would make two boards unable to
  disagree — while also living somewhere other than the file that names it (`ADR-0002`).
* **Recording the produced path in the board** (`#+OUTPUT_FILE: journal/attachments/…`). Rejected:
  the path is the producer's answer, and it changes every run. Writing it back would make the board
  a log, and the first rename of the artifact by hand would leave the board lying.
* **Falling back to the agent pass when the producer is missing.** Rejected: the file says who
  produces it; silently producing something else is a different act under the same button (§3).
* **Removing `#+OUTPUT_BY:` when the plugin is uninstalled.** Rejected: the decision belongs to the
  person who wrote the line, and the plugin may come back. A name in a file outlives a program on a
  machine.
* **A per-board "output" record in `.orgdown/`.** Rejected outright: *"删掉这个文件会丢文本里的某
  个事实吗？"* — the producer is that fact, so it belongs in the text (`ADR-0002`).
* **Letting the plugin write the board's note** (instead of `creates`). Rejected: it would make a
  program the author of the user's own text, which `ADR-0036` forbids and `ADR-0140` deliberately
  avoided.

## Compliance

* `packages/orgdown-core/src/notes/file.test.ts` — `#+OUTPUT_BY:` is read from the preamble,
  survives a body edit, is written beside `#+OUTPUT:` in the order a person would write them, and a
  blank value reads as `null`.
* `apps/web/src/entities/note/api/note-repository.test.ts` — `setOutputBy` writes the line, clears
  it, reports "nothing changed" for nothing to remove, and refuses a note that is not there.
* `apps/web/src/features/clusters/model/cluster-output.test.ts` — the producer travels with the
  output, whitespace is the same as saying nothing, and a producer without an output names nothing.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — the board offers the named plugin instead of the
  agent pass and runs it over the board; the application creates the file and the row reports the
  path; a producer this machine does not have keeps its name in the file and offers no button; the
  select writes the line and taking it away brings the agent pass back.
* `apps/web/src/features/plugins/components/PluginRunNotice.test.tsx` — the shared answer keeps
  saying what was written and what was only asked for (`ADR-0036`).
* Measured on the running application: the six observations in Consequences, screenshotted
  (`/tmp/producer-run.png`, `/tmp/producer-offline.png`).
* `pnpm verify` — the whole gate.
