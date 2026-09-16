# ADR-0185: A Plugin Can Transcribe

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `A6`, second half)
* **Scope**: `apps/api/src/plugins/manifest.ts` (`transcribe` in the closed
  trigger list), `apps/api/src/plugins/run.ts` (`input.audio`),
  `apps/api/src/transcribe/transcriber.ts` (`TranscriberChoice`),
  `apps/api/src/transcribe/handler.ts` (the refusal sentence),
  `apps/api/src/server.ts` (the run), `examples/whisper-transcribe/` (new),
  `scripts/transcribe-plugin-probe.mjs` (new); `ADR-0012` (the transcriber is a
  provider seam), `ADR-0125` §4 (the engine belongs in the host, the *choice*
  belongs to a plugin), `ADR-0134`/`ADR-0143` (triggers and `engines`),
  `ADR-0164` (the workspace setting), `ADR-0153` (two answers is a question,
  not a choice)

## Context

`ADR-0164` gave the transcriber a carrier a user could actually reach: a dialog
that writes `transcriber: { command, args }` into `.orgdown/config.json`, read
per request, no restart. That closed the half of `ADR-0125` §4 that said the
engine is a program on this machine and the user names it.

It left the other half open, and `F-CI-005` said so: **the engine is exactly one
shape — a program the user typed**. Somebody who has `whisper.cpp`, somebody who
has `mlx_whisper`, and somebody whose engine needs three flags and a language
model chosen from a folder all get the same two empty boxes. The plugin layer
already exists for "somebody else's program, with its own configuration, its own
policy and its own version" (`ADR-0003`, `ADR-0134`, `ADR-0135`, `ADR-0143`) —
what was missing is a **port** to hang it on.

## Decision

### 1. `transcribe` is a trigger, and it is handed a **path**

The closed trigger list gains one word: `transcribe`. A plugin that declares it
is asked to turn one recording into text, and `input.audio` is
`{ path, name, absolute }` — **workspace-relative, the file's name, and the
absolute path**.

The absolute path is there because a plugin runs as its own process in its own
folder: a relative path names nothing it can open. It is also the only thing
handed over — never the bytes — for the reason `ADR-0125` §4 gives: the engine is
a program on this machine either way, and piping a recording through a JSON
protocol would copy the largest file a workspace holds for no reason.

The permission is the same one a `capture` trigger needs: **`workspace:read`**.
A manifest asking to be woken with a file it may not see is self-contradictory,
and the registry refuses it before any process starts (the rule `ADR-0134` set
for `capture`).

### 2. The order is workspace setting → plugin → environment

Three carriers can name an engine, and they are tried in order of how specific
the user's act was:

1. **the workspace setting** — a program they typed in this workspace's own
   settings dialog (`ADR-0164`);
2. **an enabled, compatible plugin that declared `transcribe`** — an engine they
   installed;
3. **the environment** (`ORGDOWN_TRANSCRIBER_COMMAND`) — how a bridge started by
   hand or from a script is told.

The workspace wins for the reason `ADR-0164` already gives: a workspace that
names a program has said what it wants, and something set months ago should not
silently override the thing the user just chose.

**Disabled plugins are not engines** ("enabled is permission to be asked"), and
neither are plugins written for another version of the protocol (`ADR-0143`) —
both are already reported as not-enabled by the registry, so this file only has
to skip them.

### 3. Two plugins claiming the port is a **refusal**

When more than one enabled, compatible plugin declares `transcribe`, no engine is
chosen and the application says why:

> 2 个插件都能转写（「另一个转写」、「本地转写（whisper）」），所以这次没有替你挑一个：在「设置 ▸ 转写」里填一个程序，或者先关掉其中一个插件。

Silently picking the first folder in a listing would file a whole recording under
a program nobody named — the same mistake `ADR-0153` refuses to make when two
notes answer to one title. The sentence carries the names *and* the way out.

### 4. `{file}` is one convention, and the plugin does not write

The plugin builds its argv from its own `config.json` (`ADR-0135`), where
`{file}` becomes the recording's absolute path — **the same spelling the
workspace setting uses**. Two conventions for "put the path here" in one product
is how a plugin and a setting drift apart.

What comes back is text. The **application** appends it to the entry, as a plain
text line under the recording, through the ordinary write path and one `Cmd+Z`
(`ADR-0036`). A plugin still never writes a file of the user's — the plugin knows
how to run an engine, and the application knows what an entry is.

## Consequences

* **Measured end to end** (`scripts/transcribe-plugin-probe.mjs`, the packaged
  application, a real workspace folder, the example plugin really installed and
  really run): with nothing named in the workspace settings, pressing 转文字
  hands the stand-in engine
  `/…/orgdown-transcribe-plugin/journal/attachments/voice.m4a` — the **absolute**
  path — and the bucket file on disk gains `转写：今天和团队讨论了排期。`.
* **Falsified the other way**: with the plugin branch removed from
  `resolveTranscriber`, three tests fail (`a plugin that can transcribe is an
  engine the user installed`, the precedence test, and the two-plugin refusal):
  the engine would be the environment's or nothing, and the sentence would be
  empty.
* **The refusal is measured too**: the same probe installs a second transcriber
  plugin mid-run and presses 转文字 again — the app says the sentence above and
  the engine is **not** run (its call log does not grow).
* **The example is the specification**: `examples/whisper-transcribe/` (manifest
  + program + README) is run for real in CI by
  `apps/api/src/plugins/example-transcriber.test.ts`, and writing it caught a
  bug in the example itself — it read `config` from the request root instead of
  `request.input`.
* **`A6` is done**, both halves. The transcriber is a port: the host carries the
  file, the workspace setting or a plugin says which engine, and the
  environment is the fallback for a bridge started by hand.
* **Named, not hidden**: the timeline still has no *timestamps* (one caption
  track over the whole recording, because a transcript has no timings —
  `F-CI-005`); the plugin is handed the recording but not the entry it belongs
  to (writing into the entry is the application's act); there is no
  "auto-transcribe on capture" (that is a policy about when to spend the
  machine's time, and it belongs with the rest of the silent-intelligence
  decisions); and a plugin that is installed but **not** compatible is not a
  candidate engine, it is a row in settings that says why it is not running
  (`ADR-0143`).

## Alternatives considered

* **Hand the plugin the audio bytes.** Rejected: the protocol is a 30-second JSON
  pipe, and a recording is the biggest thing in a workspace. An engine is a
  local program either way — it can open the file itself.
* **Let the plugin be asked with the entry's text** (so it could name the task
  or the tags). Rejected for now: the transcript's home is the recording's own
  line, and handing over more of the workspace than the job needs is the thing
  this boundary exists to prevent.
* **Pick one of two plugins** (the first enabled, the newest, the one with the
  oldest id). Rejected: every tie-break is invisible in the result, and the user
  cannot tell which engine produced the words they are now reading.
* **Give transcription plugins a permission of their own.** Rejected: the
  question a `transcribe` plugin answers is "here is one of your files" —
  `workspace:read` is exactly that, and a permission nobody else can grant would
  be a second word for one thing.
* **Make the workspace setting plugin-backed** (a plugin renders the engine
  picker). Rejected: the setting is a plain command line that has to work with
  no plugin installed at all, and plugins do not run in the application's
  process (`ADR-0125` §6).

## Compliance

* `apps/api/src/plugins/manifest.test.ts` — `transcribe` parses, and a
  `transcribe` trigger without `workspace:read` is refused.
* `apps/api/src/plugins/run.test.ts` — the run input carries `audio` with the
  absolute path, and it is gated on the permission and the workspace boundary.
* `apps/api/src/transcribe/transcriber.test.ts` — the plugin engine, the
  precedence order, and the two-plugin refusal (**all three fail without the
  plugin branch**).
* `apps/api/src/transcribe/handler.test.ts` — the refusal sentence is what the
  503 says, instead of "go configure a program".
* `apps/api/src/plugins/example-transcriber.test.ts` — the example, run as a
  real process, with a stand-in engine.
* `node scripts/transcribe-plugin-probe.mjs` — the two measurements in
  Consequences.
* `pnpm verify` — the whole gate.
