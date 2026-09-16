# ADR-0140: A Plugin Can Produce a File

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the first half of the backlog's `C1` — 非笔记类的产出物)
* **Scope**: `apps/api` (`plugins/run.ts`); `apps/web` (`shared/api/plugin-bridge.ts`,
  `features/plugins/model/run-plugin.ts`, `model/apply-outcomes.ts`, `model/capture-loop.ts`,
  `model/schedule-loop.ts`, `store/plugin-store.ts`, `components/PluginsSection.tsx`,
  `components/PluginRunNotice.tsx`, `app/providers/use-workspace-repositories.ts`);
  `examples/word-count/`; `F-DP-003` (US5), `F-IA-008`/`F-OI-007`/`F-OI-008`;
  `ADR-0026` (additions are written, changes are confirmed), `ADR-0036` (the program writes),
  `ADR-0134` (triggers), `ADR-0135` (configuration), `ADR-0080` (attachments), `ADR-0125` §4

## Context

The plugin protocol could ask for three things: `text` (an answer to read), `captures` (entries
to append) and `writes` (changes to files that are already there, which the application reports
and does not apply). What it could not do is **produce something** — and that is the whole of what
the product means by a derivative: *"最终输出一个产出物…未来可能被插件扩展成视频之类的"*.

A deck, a report, a script, an audio file: each is a **new file**, and a plugin had no way to ask
for one. The gap showed up twice in the review (`ADR-0125` §4): the derivative plugins
(`F-IA-008`, `F-OI-007`, `F-OI-008`) are marked plugin-tier but have "no convention for where the
artifact lands", and the exporter judgement ("exporters stay core") was only about *what leaves
the application* — not about what a plugin adds to the workspace.

## Decision

### 1. A fourth thing to hand back: `creates`

```json
{ "text": "写好了", "creates": [{ "path": "journal/attachments/提纲.md", "text": "# 提纲\n" }] }
```

One entry per **new** file: a workspace-relative path and its text. The permission is the one
that already exists — `workspace:write` — because "may write in my workspace" is one promise, and
splitting creating from changing would be a fifth word for the same trust decision. (The settings
label changes from 请求修改文件 to **请求写入工作区**, which is what the permission has always
covered.)

### 2. Creating is an addition, so the application writes it directly

This is `ADR-0026`'s rule applied to a file rather than an entry: adding something that is not
there is an addition, and changing something that is there is an edit that needs a person.

* a **create** is written by the application, through the ordinary storage port, recorded in the
  same undo stack with **nothing before it** — so one `Cmd+Z` removes the file rather than
  emptying it, the same promise a note this application creates makes;
* a **write** stays exactly what it was: reported (`它请求修改：…（没有替你改）`), never applied.

### 3. An existing path is refused, and the refusal is reported

The creator refuses a path that already exists. Overwriting is the edit that needs a person, and
the plugin has no way to ask for it — so a derivative is a *new* file, and a plugin that wants to
produce one every day names it for the day (which is what the example does). The run records how
many of the files it asked for were actually created, and the surface says the rest:
`它请求新建：…（没有替你建：已经有一个同名的了）`.

### 4. Where an artifact lands is the plugin's choice, inside the workspace

The host validates one thing — the path stays inside the workspace, the same rule `writes` and the
share route follow — and the **guide recommends `journal/attachments/`**, where every other file
that is not text already lives (`ADR-0080`). That is not a new convention invented here: it means
an artifact can be linked from a note like any other attachment, previewed by the same renderer,
and exported by the same code.

### 5. Text only, for now, and the reason is the pipe

The protocol is one JSON object in and one out, over stdin/stdout, with a 30-second timeout. That
is fine for a report and wrong for a 50 MB video: bytes need either a file the host hands over for
the plugin to write directly, or a stream, plus a decision about size limits. **Named, not
hidden** — this record is the *text* half, and the derivative a plugin can produce today is a
Markdown/HTML/LaTeX/CSV-shaped artifact. A binary one is the next decision, and nothing here has
to change for it except the pipe.

## Consequences

* **Measured on the running application** (a real bridge, `examples/word-count` with
  `{"unit":"words","save":"journal/attachments"}`, the `demo` dataset in the window, run from the
  command palette over 间隔重复):
  * the first run answers `594 words` and the notice reads
    **`已经替它新建 1 个文件：journal/attachments/字数-2026-09-16.md`**;
  * the second run — the same day, so the same path — reads
    `它请求新建：journal/attachments/字数-2026-09-16.md（没有替你建：已经有一个同名的了）`.
    **The refusal is the evidence that the first file is really there**, which a demo carrier
    cannot be asked to list; and it is the rule of §3 caught in the act.
* **A plugin can now produce a derivative**, which is what the product means by an output type
  beyond a note. The remaining half of that story is the workbench *naming* one: today
  `#+OUTPUT:` resolves to a note, and a deck is a file some plugin makes. That is the next
  decision (a `kind`, and which plugin produces it), and it is named below rather than implied.
* The `workspace:write` permission is now visible in two shapes (a proposed change, a created
  file) and the settings label says what both are: 请求写入工作区.
* **Named, not hidden**: no binary artifacts (see §5); no artifact *listing* (a produced file is a
  file in the workspace — the guide says where, and a link is how it is read); no "produce it
  again" button (running the plugin is that); and no artifact cleanup or history beyond the
  workspace's own.

## Alternatives considered

* **Overloading `writes` and letting the application decide by whether the file exists.**
  Rejected: the plugin's *intent* would be guessed from the filesystem, and the two acts have
  different rules (one is applied, one is reported). A protocol that says which it means lets the
  refusal be a fact rather than an inference.
* **A new permission (`workspace:create`).** Rejected: the closed vocabulary is a list of trust
  decisions ("may it write in my workspace"), not of verbs, and a fifth word would make users
  reason about two switches that mean the same thing.
* **Letting a plugin write bytes now** (base64 inside the JSON). Rejected for this slice: the pipe
  and the timeout are the wrong shape for a video, and inventing the encoding before deciding the
  transport is how a protocol gets a field nobody can use (§5).
* **Artifacts in `.orgdown/`** (a folder only the application reads). Rejected: a derivative is
  something the user may want to open, link, export or delete by hand, and `.orgdown/` is where
  this application's own state lives.
* **Applying creates only when the user accepts them** (a review panel like the agent's). Rejected:
  creating a file is an addition, `ADR-0026` lets additions be direct, and the undo stack is what
  makes that safe — a four-step review for "make me a report" would be the interaction the
  product keeps removing.
* **Letting a plugin name a path outside the workspace.** Rejected: the same rule `writes` has
  followed since `ADR-0003`, and for the same reason — a program that can be asked to write
  anywhere is a program the user cannot reason about.

## Compliance

* `apps/api/src/plugins/run.test.ts` — a new file comes back as a proposal and **nothing is
  written**; creating needs `workspace:write`; a path outside the workspace is refused; a shape
  without `path`/`text` is refused.
* `apps/api/src/plugins/example.test.ts` — `examples/word-count` with `save` configured asks for
  the dated file, and the file is still not there when the bridge answers.
* `apps/web/src/features/plugins/model/run-plugin.test.ts` — the application creates what was
  asked for and counts it; a file it could not create is counted by not being counted.
* `apps/web/src/app/providers/use-artifact-writer.test.tsx` — the creator writes the file, and
  refuses to overwrite one that is already there.
* Measured on the running application: the numbers in Consequences, with the notice screenshotted.
* `pnpm verify` — the whole gate.
