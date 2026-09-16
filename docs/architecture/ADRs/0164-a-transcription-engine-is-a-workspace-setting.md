# ADR-0164: A Transcription Engine Is a Workspace Setting

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `A6`; `F-CI-005`, `ADR-0125` §4)
* **Scope**: `packages/orgdown-core` (`workspace/settings.ts`), `apps/api`
  (`transcribe/transcriber.ts`, `transcribe/handler.ts`, `server.ts`), `apps/web`
  (`shared/lib/settings/workspace-settings.ts`,
  `features/journal-settings/components/TranscriberSection.tsx`),
  `docs/guides/local-transcription.md`; `F-CI-005`; `ADR-0008` (the user's own
  programs do the intelligence), `ADR-0012` §6 (a provider seam, not a bundled
  model), `ADR-0002` (settings are not knowledge), `ADR-0125` §4 (the engine stays
  in the host; it should be a port)

## Context

Speech to text has worked since `ADR-0012` §6: the bridge runs a **program the
user names**, hands it the recording's path, and prints what it says back. The
recording never leaves the machine and OrgDown holds no credential.

The program was named by **environment variables** (`ORGDOWN_TRANSCRIBER_COMMAND`,
`ORGDOWN_TRANSCRIBER_ARGS`), read once when the bridge started. That is a fine
interface for a bridge somebody starts in a terminal and a **dead end for
everybody else**: the packaged application is opened by clicking an icon, its
service is started by the shell, and there is no place in the product where a
person can say which program they have. Pressing 「转文字」 answered
「没有配置转写程序」 and, with it, an instruction to set an environment variable —
advice a user of the application cannot take.

`ADR-0125` §4 had already called this out as the thing to fix: the engine stays
in the host, and it should become a **real port** rather than a variable.

## Decision

### 1. The choice lives in the workspace, and the bridge reads the same file

`.orgdown/config.json` gains one key:

```json
{ "version": 1, "transcriber": { "command": "whisper-cli", "args": "-f {file} --output-txt -l zh" } }
```

Read by **one reader in `orgdown-core`** (`readTranscriberChoice`), used by both
the application (which offers the fields) and the bridge (which runs what they
name) — the same arrangement the capture chords already have, and for the same
reason: a second parser is how two halves of one product start disagreeing about
one file.

`{file}` still becomes the recording's path, and `transcriberArgs` is the one
rule that turns an argument line into argv — for this setting and for the
environment variable, which spells the same thing.

### 2. The workspace wins; the environment is the fallback

`resolveTranscriber` reads the workspace first and falls back to what the process
was told. The order is stated rather than sniffed:

* a workspace that names a program has said what it wants, and a variable
  exported months ago should not silently override a choice made in the
  application;
* the environment stays the way a **headless** bridge, a script or a CI run is
  configured — nothing about that use gets worse.

### 3. Resolved per request, so choosing one takes effect at once

The bridge reads the file when a transcription is asked for, not at startup. The
alternative is a settings dialog that quietly does nothing until the application
is relaunched, which is the kind of promise this project does not make.

### 4. The failure says where to fix it

The 503 no longer points only at an environment variable: it says to choose a
program in **设置 ▸ 转写**, and keeps saying that the audio stays on this machine.
The section is two fields (program, arguments), saved when they are left or when
Enter is pressed — not on every keystroke, because each character would be a
write to the workspace file and a half-typed program is a program that fails.

## Consequences

* **Measured on the packaged `OrgDown.app`** with a real workspace folder and a
  stand-in program on disk: before anything is chosen, 「转文字」 answers with the
  new sentence; choosing the program and its arguments in the settings dialog
  writes `"transcriber": {"command": "…/transcribe.sh", "args": "--file {file}
  --language zh"}` into `.orgdown/config.json`; **without restarting anything**,
  the next click runs that program — the probe's script printed its own argv, so
  the response shows `--file` and the **expanded absolute path of the
  recording** — and the transcript lands in the bucket file under the link
  (`/tmp/transcriber-*.png`).
* **The port has one shape**: a program the user names. `ADR-0125` §4's other
  half — a **plugin** supplying an engine — is now *reachable* (there is a place
  to choose from) but not built, and it is a decision of its own: a plugin
  engine would hand a plugin the audio's path and take text back, which is a new
  clause in the plugin protocol rather than a new field here.
* **A machine fact travels with the notes**, deliberately: the choice is a
  workspace setting like the capture chords, so a workspace carried to a laptop
  that has no such program fails with the command named — a diagnosis, not a
  mystery. The alternative (a per-machine carrier) does not exist in this
  application yet, and inventing one for this field alone would be a second
  place to look for settings.
* **What lands in the file is unchanged** (`F-CI-004` C4's promise): the
  transcript is still plain text written into the entry by the ordinary save
  path, so it is undoable and searchable exactly as before. Swapping the engine
  changes nothing about the notes.
* **Named, not hidden**: no plugin-supplied engine, no packaged model, no
  hosting, no language detection, no per-recording choice of program, and no
  check that the named program exists until it is run (which is where the
  program's own error is the honest answer).

## Alternatives considered

* **Keep the environment variable and document it better.** Rejected: it is not
  a documentation problem. A user of the packaged application cannot set it at
  all, and the guide's own table of failure messages ends in "start the bridge
  with …", which is a developer's instruction.
* **A per-machine settings carrier** (user data rather than the workspace).
  Rejected for now: no such carrier exists, every other setting in this product
  lives in `.orgdown/config.json`, and a field that lives somewhere else is a
  field nobody finds.
* **Let the environment win when both are set.** Rejected: the environment is
  the older, less visible carrier, and the workspace is the one the user just
  edited in a dialog.
* **Bundle a model.** Rejected by `ADR-0012` §6 and `ADR-0008` before this
  record: gigabytes shipped, a language chosen for the user, and a transcription
  pipeline this application would then own.
* **Guess the program when nothing is configured.** Rejected: a wrong program
  name fails where nobody is looking, and "no transcriber" is a state with a
  fix rather than a guess.

## Compliance

* `packages/orgdown-core/src/workspace/settings.test.ts` — the choice is read,
  trimmed, and refused when it has no command; an argument line becomes argv by
  one rule.
* `apps/api/src/transcribe/transcriber.test.ts` — the workspace answer is read
  per request; it beats the environment; the environment is the fallback; a file
  nobody can read is "nothing configured" rather than an error.
* `apps/api/src/server.test.ts` — the route transcribes through the workspace's
  own program **with no environment at all** (the packaged application's shape),
  a change to the file takes effect on the next call with no restart, and the
  workspace beats a configured environment transcriber.
* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — the setting
  round-trips through the workspace carrier, and shares the bridge's reader.
* `apps/web/src/features/journal-settings/JournalSettingsDialog.test.tsx` — the
  two fields write the file the bridge reads, and emptying the program clears it.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/transcriber-unset.png`, `/tmp/transcriber-settings.png`,
  `/tmp/transcriber-done.png`) with the bucket file read from disk.
* `pnpm verify` — the whole gate.
