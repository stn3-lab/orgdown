# @orgdown/api

The local **agent bridge**: OrgDown does not talk to models, it drives the
agents you already installed and signed in to. See
[ADR-0008](../../docs/architecture/ADRs/0008-local-agents-for-intelligence.md).

This process holds **no credentials**. There is nothing here to leak, rotate or
bill twice.

## Why a process at all

A browser cannot start a program. Something local has to run the agent, and
this is that something. The desktop shell will replace or embed it later behind
the same HTTP surface, so no feature has to change when it does.

## Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Liveness. Says nothing about configuration. |
| `GET` | `/agents` | Which agents this machine actually has, and the default. |
| `POST` | `/agents/run` | Runs a prompt through one of them. |
| `POST` | `/capture` | Appends a capture to the workspace journal, for the runs where no window is open (`F-CI-004`, `ADR-0012`). |
| `POST` | `/transcribe` | Runs the user's own speech-to-text program over an attachment and returns its text (`F-CI-005`). |
| `GET` | anything else | The built web app, when `ORGDOWN_WEB_ROOT` is set (ADR-0011). Client routes fall back to `index.html`; anything outside the web root is refused. |

`POST /agents/run` takes `{ agent?, prompt, workingDirectory? }` and answers
`{ text, agent }`. A missing agent is `503` with an explanation; a missing
prompt is `400`; a prompt too large to travel as an argument is `413`; an agent
that fails is `502`; one that runs too long is `504`.

`POST /capture` takes `{ text, sourceUrl?, capturedFrom?, capturedApp?, capturedWindow? }`
and answers `{ id, bucket, createdAt }`. A missing workspace is `409` with an
explanation; a missing text is `400`; a write that fails is `500` with the
reason.

## Capture with no window

The interface writes its own captures: it holds the directory handle, so it is
the writer while it is open. This endpoint exists for the runs where nothing is
open — the desktop shell's global shortcut, automation, and the command line
(`F-CI-004.3`) — and it appends through the **same** `@orgdown/orgdown-core`
functions the interface uses, so a bucket written here cannot drift from one
written there.

Two properties make it safe to have a second writer at all:

* **Append only.** A capture adds an entry; it never rewrites one. The worst two
  concurrent captures can do is order themselves differently, and they are
  serialised per workspace inside this process, so even that does not happen.
* **The application re-reads.** When a window next has focus it re-reads the
  changed bucket through the workspace change signal, so an entry captured while
  it was closed appears without a restart.

Where the entry lands is not the caller's decision: the bucket comes from
`journal/paths` in core, using the workspace's configured granularity
(`.orgdown/config.json`, default weekly). Context values are stored in the entry's
property drawer, and the format rules — a window title flattened to one capped
line, no empty properties — live in core with the rest of the format
(`ADR-0012` §1).

### From the command line

The same writer is exposed as a command, so a thought can be captured from a
terminal, a script or an editor hook without opening anything (`F-CI-004.3`,
`F-DP-007`):

```bash
export ORGDOWN_WORKSPACE="$HOME/notes"

orgdown capture "读到间隔重复比死记硬背省时间"
printf '一段从管道来的话' | orgdown capture -
orgdown capture "标题" - --app com.apple.Terminal --window "zsh" --json
```

`--from` records the document it came from, `--url` the page it is about, and
`--app` / `--window` the context the shell would have supplied. `--json`
answers with `{ id, bucket, createdAt }` for scripts; the plain answer is one
line naming the file.

Exit codes: `0` stored, `1` the write failed, `2` the invocation or the
configuration was unusable. Standard input is read when it is a pipe, or when
`-` / `--stdin` asks for it; a terminal is never waited on, so the command
answers instead of hanging.

`pnpm install` puts `orgdown` on the package's `PATH`; without it,
`node apps/api/src/cli/main.ts …` is the same program.

## Speech to text

`POST /transcribe` takes `{ path }` — a file under `journal/attachments/`, not
any file in the workspace, because the program it runs belongs to the user — and
answers `{ text }`. `400` for a path that is not an attachment, `404` when the
file is gone, `409` when no workspace is configured, `503` when no transcriber
is, and `502` when the program fails.

Two rules shape it:

* **Nothing is assumed.** OrgDown does not ship a model and does not guess at a
  program's name or flags; `ORGDOWN_TRANSCRIBER_COMMAND` names it and
  `ORGDOWN_TRANSCRIBER_ARGS` says how it wants the file. A wrong guess would
  fail in a process the user cannot see.
* **Nothing leaves the machine.** The bridge hands the file to that program and
  returns what it printed. There is no key, because there is no service.

[`docs/guides/local-transcription.md`](../../docs/guides/local-transcription.md)
has examples for the common local transcribers.

## Configuration

There are no API keys. Configuration only says *which* agents to drive and how:

| Variable | Meaning |
| :--- | :--- |
| `ORGDOWN_DEFAULT_AGENT` | Agent used when a request does not name one. Falls through to the first installed agent when this one is not installed. |
| `ORGDOWN_WORKSPACE` | Directory a run starts in, so the agent can read the notes, and the journal a capture is appended to. Unset means no file access and no capture target. |
| `ORGDOWN_WEB_ROOT` | Built web app to serve. Unset means this process is only the API; the desktop shell sets it so the app and the bridge share one origin. |
| `ORGDOWN_AGENT_TIMEOUT_MS` | Ceiling on one agent run. Defaults to two minutes. |
| `ORGDOWN_TRANSCRIBER_TIMEOUT_MS` | Ceiling on one transcription. Defaults to ten minutes, because transcribing takes as long as it takes. |
| `PORT` | Listen port. Defaults to `3000`. |
| `ORGDOWN_AGENT_<ID>_COMMAND` | Point at a different executable. |
| `ORGDOWN_AGENT_<ID>_ARGS` | Correct the flags for your CLI version. |
| `ORGDOWN_AGENT_<ID>_DISABLED` | Remove an agent. |
| `ORGDOWN_TRANSCRIBER_COMMAND` | The speech-to-text program to run. Unset means transcription is unavailable, and says so. |
| `ORGDOWN_TRANSCRIBER_ARGS` | Arguments for it, where `{file}` becomes the audio file's path. Defaults to `{file}`. |

### Finding an agent

Availability is a `PATH` lookup, never a probe. The search path is the
process's own `PATH` extended with the user-level prefixes an app does not
inherit — `~/.local/bin`, `~/Library/pnpm`, `~/.npm-global/bin`, Homebrew, and
the `bin` of every Node install an nvm/fnm/mise version manager keeps outside
`PATH`. A bridge started by the desktop shell therefore sees the same agents
the terminal does, without running anything to find out.

## Agents known out of the box

The prompt goes wherever the CLI can take it, and nowhere else:

| Agent | Non-interactive invocation | Prompt | Permission stance |
| :--- | :--- | :--- | :--- |
| `codex` | `codex exec --skip-git-repo-check --sandbox workspace-write` | stdin | Workspace writes only (macOS/Linux); full access on Windows, whose sandbox rejects the agent's own shell |
| `claude` | `claude -p --permission-mode acceptEdits` | stdin | Edits allowed, commands not |
| `gemini` | `gemini --approval-mode auto_edit` | stdin | Edits allowed, commands not |
| `copilot` | `copilot --allow-all-tools` | stdin | All tools — the only mode that does not stop for an approval nobody can give |
| `cursor-agent` | `cursor-agent --print --force --trust --workspace <dir>` | stdin | Forced, workspace-scoped |
| `opencode` | `opencode run` | stdin | As configured in OpenCode |
| `qwen` | `qwen --yolo` | stdin | All tools |
| `aider` | `aider --yes-always --message <prompt>` | **argument** | Edits only; no git, no shell suggestions |

Verification status is worth being plain about. `codex` and `claude` are
exercised on this machine; `gemini` and the rest follow the
[Open Design](https://github.com/nexu-io/open-design) adapter catalog, which
has field-tested these invocations, and are the first thing to override if your
CLI version disagrees.

Agents that need a JSON-RPC session rather than one command per prompt (Devin,
Kiro, Vibe) are **not** listed: that is a second transport, not a second
definition, and every feature here is one prompt with one answer.

Two rules make a definition a definition:

* A `{prompt}` placeholder wins over `promptViaStdin`. That is how you put an
  agent back on arguments (`ORGDOWN_AGENT_CLAUDE_ARGS="-p {prompt}"`) without
  patching anything.
* `{cwd}` names the working directory for a CLI that does not inherit it. When
  there is no workspace, the placeholder and its flag are dropped together.

Only Aider takes the prompt as an argument, and it is the only definition that
declares `maxPromptArgBytes`: command lines have a length limit, and a prompt
that crosses it makes the operating system throw a spawn error that names
neither the agent nor the reason. The bridge checks the budget first and
answers `413` with the size it saw.

Defining `ORGDOWN_AGENT_MYAGENT_COMMAND` adds one we have never heard of — no
code change, because a definition is data.

## Running it

```bash
pnpm --filter @orgdown/api dev     # node --watch, no build step
pnpm --filter @orgdown/api test    # node --test
pnpm --filter @orgdown/api type-check   # tsc --noEmit; Node never compiles this package
```

Configuration comes from the process environment, so grant workspace access on
the command line when you want the agent to read your notes:

```bash
ORGDOWN_WORKSPACE="$HOME/notes" pnpm --filter @orgdown/api dev
```

Node runs the TypeScript directly, which is why this package has **no
third-party dependencies** — one workspace package for the file format
(`@orgdown/orgdown-core`) and no test runner. Core is written to be loadable by
Node, not only by a bundler, precisely so the bridge and the interface can write
one format from one definition.

## Testing

The suite injects fake runners and a fake `PATH`, so it never runs a real agent,
never spends money and needs no socket. The timeout path is exercised with a
child that deliberately never exits.
