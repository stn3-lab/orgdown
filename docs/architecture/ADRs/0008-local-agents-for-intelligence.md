# ADR-0008: Silent Intelligence Drives the User's Local Agents

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: All AI capabilities (`F-IA-*`, `F-OI-007`, `F-OI-008`, `F-LR-002`)
* **Supersedes**: the assumption, recorded in earlier planning, that OrgDown would
  hold provider API keys and call model endpoints itself

## Context

`F-IA-*` describes AI that works quietly in the background: classifying,
tagging, connecting and drafting. Reaching a model requires credentials, and the
obvious design is a server that holds them — which is why the repository split
client-safe variables from server-side ones before any AI work began
(`docs/guides/secrets-management.md`).

That design has costs that only become visible when you look at who is actually
using the product. A knowledge worker running OrgDown already has Codex, Claude
Code or a similar agent installed, authenticated, and paid for. Asking them to
obtain a second credential, for a second bill, so that OrgDown can send their
private notes to an endpoint they did not choose, is a worse trade than using
what they already have.

## Decision

**OrgDown drives the user's own local agents rather than talking to models.**

### 1. A local bridge, not a credential holder

`apps/api` is a local companion process. It exposes a small HTTP surface and
spawns a configured agent CLI. It holds **no credentials at all** — there is
nothing to leak, nothing to rotate, and nothing for a deployment to
misconfigure.

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Liveness, saying nothing about configuration. |
| `GET` | `/agents` | Which agents this machine actually has. |
| `POST` | `/agents/run` | Runs a prompt through one of them. |

### 2. The browser cannot spawn processes, so a companion exists

The web client runs in a sandbox with no ability to start a program. Either a
local service or the desktop shell has to do it. The companion is that service;
the desktop shell will replace or embed it later, behind the same HTTP surface,
so no feature has to change when it does.

### 3. Agents are declared, not hard-coded guesses

Each CLI spells non-interactive execution differently, and a wrong guess fails
inside a process the user cannot see. Definitions therefore carry their
arguments as a template, and every part is overridable from the environment:

* `ORGDOWN_AGENT_<ID>_COMMAND` — point at a different executable.
* `ORGDOWN_AGENT_<ID>_ARGS` — correct the flags for the user's version.
* `ORGDOWN_AGENT_<ID>_DISABLED` — remove an agent.
* `ORGDOWN_AGENT_<ID>_COMMAND` for an unknown id — add one we do not know about.

Availability is answered by looking the executable up on `PATH`, never by
running it: probing a program would be a side effect we cannot predict.

### 4. Output is returned, not reinterpreted

The agent's standard output is the answer. A bridge that parsed, summarised or
"cleaned" it would be second-guessing a tool the user deliberately chose.

### 5. Invocations are bounded and cancellable

Every run has a timeout and can be cancelled, and the timeout ends the request
even if the child ignores the termination signal. Waiting for a process that
never exits is a hung app, not a slow one.

### 6. Eight agents ship, and the prompt rides on standard input

`codex`, `claude`, `gemini`, `copilot`, `cursor-agent`, `opencode`, `qwen` and
`aider` are known out of the box. All but Aider take the prompt on standard
input, for two reasons: an argument is visible to anything that can list
processes, and an argument has a length limit whose failure mode —
`E2BIG` on Linux, `ENAMETOOLONG` on Windows — names neither the agent nor the
reason. Aider cannot do this: both of its prompt flags read `-` as a filename,
so its definition declares the byte budget that turns an over-long prompt into
a message instead of a spawn error.

The adapter catalog and its per-CLI notes are adapted from
[Open Design](https://github.com/nexu-io/open-design)'s agent-adapter work
(Apache-2.0), which has field-tested these invocations. Three differences are
deliberate and recorded here:

* **No JSON stream parsing.** They read `--output-format stream-json` to build a
  live event feed. OrgDown shows an answer, not a live feed, so a stream would
  arrive as noise. Adding a feed later means adding a parser, not changing the
  seam.
* **No version probe.** They run `--version` to detect an agent and report it in
  a picker. Availability here stays a `PATH` lookup, per point 3 above.
* **No Agent Client Protocol transport.** Agents that speak JSON-RPC over stdio
  (Devin, Kiro, Kilo, Vibe, Pi) are not listed: reaching them is a second
  transport rather than a second definition, and every feature OrgDown has is a
  single prompt with a single answer.
* **Narrower permission modes where the CLI offers one.** They run Claude with
  `--permission-mode bypassPermissions` and Gemini with `--yolo`, because the
  prompts they compose are the user's own. OrgDown puts *note text* in the
  prompt, and a note is content the agent did not write: an agent that can run
  arbitrary commands turns any note into an execution primitive. Claude and
  Gemini therefore get edit-only approval, and both are overridable with
  `ORGDOWN_AGENT_<ID>_ARGS`. Copilot, Cursor and Qwen keep the wider flags their
  adapters were written against, because no narrower non-interactive mode is
  evidenced for them — that trade-off is named in the adapter table rather than
  hidden.

### 7. A definition is data, and the default agent follows what is installed

A definition is `command`, `args`, an optional `env`, an optional byte budget
and an optional `installUrl` for the "not installed" answer. A `{prompt}`
placeholder overrides the stdin flag, and `{cwd}` names the working directory
for a CLI that does not inherit it — which is the whole adapter surface.

The agent that answers when a request does not name one is resolved per request:
the configured default while it is installed, otherwise the first installed
agent in preference order. A user with Claude Code but not Codex should not have
to discover `ORGDOWN_DEFAULT_AGENT` before AI features work.

## Consequences

### Positive

* No API key exists anywhere in the product, which removes the credential
  lifecycle, the billing duplication, and the largest class of leak.
* The agent brings capabilities OrgDown would otherwise have to build: tool use,
  file access, retrieval, sub-agents, MCP servers.
* The user's provider choice, model choice and spend stay theirs.
* Prompts can be sent on standard input where a CLI supports it, keeping note
  text out of the process list.
* Supporting a new agent is a data change. Eight are known, and a user can add
  or correct one without patching OrgDown.

### Negative

* AI features require a local companion process, so a plain web deployment has
  none of them. This is honest rather than hidden: the client reports which
  agents are available and degrades when none are.
* Behaviour varies by agent and by its version, which the overrides above exist
  to absorb. Adapters that were adapted rather than exercised on this machine
  are labelled as such in `apps/api/README.md`.
* Latency is an agent's latency, which is longer than a bare completion.
* The desktop shell becomes more important, since it can bundle the bridge.

## Alternatives considered

* **Server-side provider keys, calling vendor APIs directly.** Rejected: it
  duplicates a subscription the user already has, and puts their notes through
  an endpoint of our choosing.
* **Calling vendors from the browser.** Rejected outright: `VITE_` variables are
  public, so this would publish the user's credential.
* **Bundling a local model.** Rejected for now: distribution size and quality
  are both far outside the current scope, though the seam would accept it.

## Compliance

* The bridge must not read, store or forward credentials of any kind.
* Every invocation must be bounded by a timeout and cancellable.
* A missing agent is a `503` with an explanation, never a crash.
* Adding an agent means adding a definition, not a code path.
* A prompt that cannot be delivered is refused before a process starts, with the
  size that was measured.
