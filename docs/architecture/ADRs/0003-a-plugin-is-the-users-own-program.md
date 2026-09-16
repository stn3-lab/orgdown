# ADR-0003: A Plugin Is the User's Own Program

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (`plugins/`, `server.ts`), the workspace's `.orgdown/plugins/`;
  `F-DP-003` AC1–AC5, `F-DP-002` US-DP-002.5; `ADR-0002`, `ADR-0008`, `ADR-0023`

## Context

`F-DP-003` asks for a plugin system: a marketplace, one-click installation, permission prompts,
updates, and plugins of many kinds. The PRD describes it as a platform feature, and the
architecture backlog has carried `ADR-0003` — *plugin capability model and permission scopes* —
since the beginning, because everything else about plugins depends on the answer.

Two facts about this product decide most of the answer.

**There is nowhere to host a marketplace.** OrgDown is local-first with no account and no
server (`ADR-0002`). "Discover and install" implies a registry somebody operates, which is a
decision about running a service for other people — the same decision this record declined to
make for publishing (`ADR-0050` §7). Installing a plugin therefore means *putting a folder in
the workspace*, and the marketplace is a later feature that needs its own record.

**A program the user installs is not sandboxed by us, and saying otherwise would be the
dangerous part.** Node's own documentation says its `vm` module is not a security mechanism;
a browser iframe sandboxing a plugin that has the workspace in its origin is theatre. Every
"plugin sandbox" that shipped in good faith has been a promise the platform could not keep.
The honest position is the one that made the local agent bridge safe (`ADR-0008`, `ADR-0023`):
**the user chooses what runs on their machine, and the application's job is to be precise
about what it hands over.**

## Decision

### 1. A plugin is a local command, declared by a manifest

```
.orgdown/plugins/<id>/plugin.json
{
  "manifestVersion": 1,
  "id": "orgdown-srs",
  "name": "间隔重复",
  "version": "1.0.0",
  "command": "node",
  "args": ["plugin.mjs"],
  "permissions": ["workspace:read", "workspace:write"],
  "engines": { "orgdown": ">=0.1" }
}
```

The bridge runs it the way it runs a local agent: a child process, the workspace as its working
directory, one JSON request on stdin and one JSON response on stdout, with a timeout. Nothing
is loaded into the application's own process, so a plugin cannot reach the app's tokens, its
provider handles, or its DOM.

### 2. We do not claim to sandbox it

The manifest's `command` is a program with the user's privileges. It can read the filesystem,
open sockets and outlive the request, and no list of permissions we write down changes that.
What they change is what **the bridge hands over**, which is the part we actually control.

This is written into the interface rather than into a footnote: enabling a plugin shows what
it asked for, and the sentence that it runs as a program of the user's own.

### 3. Permissions are a closed vocabulary, and the bridge is where they are enforced

`workspace:read`, `workspace:write`, `journal:capture`, `network`. The names are checked in one
place (`plugins/manifest.ts`), and each one is enforced at the boundary that owns the thing it
names:

* `workspace:read` — a request may carry file text only with it;
* `workspace:write` — a response may carry writes only with it, and every path must stay inside
  the workspace (the same rule the share route follows, `ADR-0050` §3);
* `journal:capture` — a plugin may append an entry to the journal, and nothing else;
* `network` — **declared, not enforceable.** A child process's sockets are its own; the entry
  exists so the user is told, and so a future sandbox (a container, a WASM host) has a name to
  bind. Pretending to enforce it would be worse than saying so.

### 4. An unknown permission is a refusal, not a shrug

A manifest naming something outside the vocabulary does not load. A plugin whose manifest we
cannot read is not run. A request for a capability the plugin did not declare is refused with
the name of the missing permission, because "it did not work" is not something a plugin author
or a user can act on.

### 5. Enabling is explicit, per plugin, and kept beside the workspace

`.orgdown/plugins.json` holds the ids the user turned on. Discovery (`GET /plugins`) lists what
is installed and says what it wants; nothing runs until a plugin is enabled *and* asked to run.

## Consequences

* The platform stage has its first real piece: a plugin can be written, installed by hand,
  listed with its permissions, and run — without a server and without a lie about isolation.
* Everything a plugin can do is one of four verbs, and three of them are enforced where the
  resource lives. Growing the vocabulary is a decision per verb, not a new mechanism.
* A plugin runs as the user, so a malicious plugin can do what any other program the user runs
  can do. The mitigation is informed consent and a small surface, not a sandbox — and the
  interface says so.
* The marketplace (`AC3`), updates (`AC4`), the plugin UI in settings (`AC1`–`AC3` of US2) and
  per-plugin configuration (`US3.4`) are still unbuilt, and are listed in `F-DP-003`.

## Alternatives considered

* **Load plugins as ES modules in the application.** Rejected: same process, same tokens, same
  files; the only difference would be that it looked tidy.
* **Sandbox in an iframe or a worker.** Rejected for the browser half (the workspace is in the
  page's origin, so a same-origin frame is not a boundary) and deferred for the desktop half
  (a separate process with a narrowed environment is the real answer, and it is a bigger
  decision than this record).
* **A plugin registry service.** Rejected for now: it is a hosted service with other people's
  code in it, which is exactly the decision `ADR-0050` §7 declined to make for publishing.
* **No plugins at all.** Rejected: the PRD asks for them, the architecture has a place for
  them, and the shape above is small enough to be honest about.

## Compliance

* `apps/api/src/plugins/manifest.test.ts` — a manifest is read; an unknown permission, a
  missing command or an unreadable file is refused rather than half-read.
* `apps/api/src/plugins/registry.test.ts` — the list comes from what is installed, and what is
  enabled is remembered beside the workspace.
* `apps/api/src/plugins/run.test.ts` — a request carries file text only with `workspace:read`;
  a write is refused without `workspace:write`, and refused for a path outside the workspace
  even with it; a plugin that crashes, times out or answers nonsense is reported as a failure
  rather than as an answer.
* `apps/api/src/server.test.ts` — the routes are loopback-only, whatever the LAN switch says.
