# ADR-0167: A Connector Is a Scheduled Plugin With One Owned File

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `A7`; `F-CI-006`, `F-CI-007`, `F-OI-003`)
* **Scope**: `examples/page-mirror/`, `apps/api` (`plugins/example-connector.test.ts`),
  `apps/web` (`features/plugins/components/PluginScheduler.tsx`,
  `app/providers/use-workspace-repositories.ts`,
  `features/plugins/components/PluginScheduler.test.tsx`),
  `docs/guides/writing-a-plugin.md` §8; `ADR-0125` §4 (connectors belong to the
  plugin layer), `ADR-0135` (a plugin's own configuration), `ADR-0136` (a
  scheduled turn), `ADR-0140`/`ADR-0150` (a file, and refreshing your own),
  `ADR-0036` (the application writes)

## Context

`ADR-0125` §4 sent OCR, e-mail and connectors to the plugin layer — they need the
network, they need a credential, and their failures are somebody else's server —
and the backlog recorded what they were waiting for: **`E1`'s config carrier and
`D1`'s schedule**. Both arrived (`ADR-0135`, `ADR-0136`), and then one more piece
that connectors specifically needed (`ADR-0150`): a plugin may **refresh a file it
produced**, which is what "mirror this page into my workspace" means.

The review's §2 table still said the opposite — `长驻 / 服务式（连接器…）❌ 一次运行一个进程；连接器类插件没有立足点`
— and nothing in the repository proved otherwise. A capability that exists only
in a paragraph is a capability nobody can copy, and `examples/word-count` had
already shown what the difference is worth for triggers.

## Decision

### 1. Four existing things compose, and no new host machinery is added

A connector is:

* **a scheduled plugin** (`triggers: ["schedule"]`, `schedule: "day"`) — no
  daemon, no listener; the application asks while it is open, and a day nobody
  was there for is simply the next day (`ADR-0136`);
* **a configuration** the user fills in — the address, the destination, and the
  credential, in `.orgdown/plugins/<id>/config.json`, which the host hands over
  as `input.config` without interpreting (`ADR-0135`);
* **one path asked for as both `creates` and `writes`** — the first run creates
  it, every run after that refreshes it, and the application touches only paths
  **that plugin** produced (`ADR-0140`, `ADR-0150`);
* **an answer, never a write of its own** (`ADR-0036`): the program fetches and
  prints; the application writes what it asked for, into the user's own undo
  history.

### 2. The example is the specification

`examples/page-mirror/` is a working connector: `url` (http/https only), `save`,
and an optional `token` sent as a bearer header. It mirrors **text**: a raw
Markdown file, a plain document, a wiki's text endpoint. It refuses rather than
guesses when the answer is HTML, when the body is empty, when the server says
anything but 2xx, or when a key is missing — and on every one of those paths it
**touches nothing**, because a scheduled run happens unattended and a failed
fetch must never empty the mirror it was supposed to refresh.

`apps/api/src/plugins/example-connector.test.ts` runs it as a **real process**
against a throwaway HTTP server, so the shape is executable: the same manifest
reader, the same permission checks, the same stdin and stdout a user's plugin
meets.

### 3. What a connector is still not

**Nothing lives long.** One invocation, one process, then it exits. A plugin that
has to *listen* — a socket, a watched folder, an incremental sync that keeps a
connection open — still has no footing, and that is the platform gap this record
leaves named (`plugin-architecture-review.md` §5.1) rather than implying that
"connector" means "service".

## Consequences

* **Measured on the packaged `OrgDown.app`** with a real workspace folder and a
  throwaway HTTP server: the first run answers
  `已经替你建了 1 个文件：journal/attachments/项目笔记.md`; the page is then changed
  and a second run answers
  `已经替它更新它自己产出过的文件：journal/attachments/项目笔记.md`; the file on disk
  says `第二版` and `.orgdown/plugins/page-mirror/produced.json` holds that path
  (`/tmp/connector-*.png`). A **scheduled** turn (no `last-run`, the application
  just opened) produces the same file **and** the same ownership memory.
* **A real defect was found by that probe, and fixed.** With a plugin due at
  startup, the scheduled turn created the file and **did not remember that it had
  produced it** — so the next turn could not refresh it, which is a connector
  that can never keep a file up to date. Two causes, both fixed:
  1. `PluginScheduler` fired **before the workspace was resolved**, when the
     carrier in hand is the provisional in-memory one the application starts
     with;
  2. `usePluginOutcomeTarget` wrote the file through a `useMemoizedFn` (which
     reads the *current* carrier) while reading and writing the ownership memory
     through a plain closure (which kept the carrier of the render that built
     it) — so one write was split across two carriers.
  The fix is both halves: the scheduler waits for a workspace it can trust, and
  the produced-files memory is read and written **at call time** like the writers
  beside it. `PluginScheduler.test.tsx` holds the pair, and removing the guard
  makes it fail.
* **`A7` has its first member**, and the review's §2 row is corrected: connectors
  *can* be written today; what is missing is long-lived plugins, which is a
  different capability.
* **`E7` is unaffected and still waiting on its product decision** — the
  *mechanism* it needs is now demonstrated by a shipped example, but whether the
  built-in calendar subscription starts writing into the workspace is the user's
  call, not this record's.
* **Named, not hidden**: `token` is plaintext in the workspace (as every plugin
  setting is, `ADR-0135`); no redirect handling, no pagination, no cookie jar,
  no scheduling finer than a day, no incremental sync, and no long-lived plugin
  host.

## Alternatives considered

* **A built-in connector framework** (a host-side "fetch this URL" capability).
  Rejected: the network, the credential and the format are exactly the three
  things `ADR-0125` §4 moved out of the host, and a framework would put them
  back one feature at a time.
* **Let the plugin write its own file.** Rejected: `ADR-0036`. The application
  writing is what puts the result in the same undo history as everything else,
  and what makes "only your own file" enforceable.
* **Give the mirror a dated filename** (the workaround `ADR-0150` removed).
  Rejected: it is the same page every day, and a workspace with 30 copies of it
  is not a mirror.
* **Convert HTML in the example.** Rejected: the converter would live in the
  plugin, and one that guesses is how a workspace fills with rubble — the
  example says which text endpoint to use instead.
* **Keep the review's "connectors have no footing" line and change nothing.**
  Rejected: it had already become false when `ADR-0136` and `ADR-0150` landed,
  and a documentation row that describes the past is how the next person
  re-decides something that is already settled.

## Compliance

* `apps/api/src/plugins/example-connector.test.ts` — the example run for real
  against a served page: one path in `creates` and `writes`, the source line and
  the fetch moment in the mirror, a 503 and an empty body and an HTML page each
  refused with their own sentence, and a missing key named.
* `apps/web/src/features/plugins/components/PluginScheduler.test.tsx` — a
  scheduled turn writes the file **and** the produced-files memory into the same
  carrier, and nothing runs while the workspace is still resolving (removing the
  guard fails it).
* `docs/guides/writing-a-plugin.md` §8 — the shape in prose, with the three
  lessons the example taught.
* Measured on the running application: the observations in Consequences, with
  `.orgdown/plugins/page-mirror/produced.json` and the mirrored file read from
  disk (`/tmp/connector-run.png`, `/tmp/connector-scheduled.png`).
* `pnpm verify` — the whole gate.
