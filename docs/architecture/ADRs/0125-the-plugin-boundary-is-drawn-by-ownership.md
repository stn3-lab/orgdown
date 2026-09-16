# ADR-0125: The Plugin Boundary Is Drawn by Ownership

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/api` (the plugin host: `plugins/**`, `server.ts`), `apps/web`
  (`features/plugins/**`, `shared/api/plugin-bridge.ts`), `packages/*` where a capability's
  home is being reconsidered; `F-DP-003` (US1–US5), `F-OI-003`, `F-CI-006`, `F-CI-007`,
  `F-LR-001`, `F-LR-002`, `F-IA-008`, `F-OI-007`, `F-OI-008`;
  `ADR-0003` (a plugin is the user's own program), `ADR-0065` (enabling is the user's answer),
  `ADR-0002` (the text is the truth), `ADR-0036` (the program writes), `ADR-0008` (the user's
  own agents), `ADR-0076` (a shipped application runs what it ships);
  `docs/architecture/plugin-architecture-review.md` (the evidence)

## Context

The plugin model landed in two pieces — the capability model and the process boundary
(`ADR-0003`), then the user's two answers, enable and run (`ADR-0065`) — and the module map
has been carrying five features as "plugin tier" (`orgdown-srs`, `orgdown-audio`,
`orgdown-video`, `orgdown-derivatives`) without a rule that says what "plugin tier" *means*.

An inventory of the host (in `plugin-architecture-review.md`, from the code and not from
memory) says the platform today is **one shape**: a program the user placed in the workspace,
enabled by hand, **run by hand**, answering one request with `text`, `writes` or `captures`.
Everything else the PRD's `F-DP-003` asks for is absent: no trigger, no queue, no command
registration, no per-plugin configuration, no `engines` check (the field is in `ADR-0003`'s
example and is not parsed by `manifest.ts`), no example plugin, no update or uninstall.

Two questions follow, and the second is the one this record exists for: **what may a plugin
be asked to do, and which of the things OrgDown already does should move to the other side of
that line?** Without a rule, "should this be a plugin?" gets answered by taste, and the answer
drifts as the product grows.

## Decision

### 1. Five rings, and a capability belongs to exactly one

| Ring | Owns | Never does |
| :--- | :--- | :--- |
| **L0 kernel** (`packages/orgdown-core`) | The text and its identity: parsing and serialisation, blocks and anchors, the journal layout, editing primitives, snapshots | Touch IO, the network, or run a user's program |
| **L1 host** (`apps/api`, the app's providers) | Ports and capabilities: storage, the index's definition, the command registry, change signals, the configuration carrier, history, the share server, the agent bridge, the plugin host | Hold content that the text does not have |
| **L2 built-ins** (`apps/web/src/features/**`) | The daily loop and the surfaces: capture, the timeline, the editor, tasks, the calendar, the review, insights, the assistant, import/export UI | Be replaced by a plugin; be loaded from outside |
| **L3 declarative extensions** (files in the workspace) | Templates, saved views, prompts, export layouts, manifests — **data the host renders** | Execute anything |
| **L4 plugins** (programs the user installs) | One run at a time, on declared permissions, answering with text, writes or captures | Write files itself; reach into the application's process, its DOM or its tokens |

### 2. The four questions that place a capability

In order; the first one that answers yes decides.

1. **Does it own the truth?** (the text, identity, layout) → L0/L1, and it never moves out.
2. **Does it need a permission?** (network, credentials, a subprocess, a heavy dependency, a
   slow job) → L4 — unless it is part of the daily loop and needs to be instant, in which case
   it is an L1 port with an L2 face.
3. **Does it have to be inside the editor or the millisecond?** (per-line decorations,
   completion, paging) → L2; a plugin cannot be there under `ADR-0003`.
4. **Is it one person's workflow or one third party's format?** → L3 if a file can describe
   it, L4 if a program has to run it.

### 3. Optional is not the same as pluggable

A built-in feature may be **off by default and switchable** — `suggestTagsOnCapture`,
`clipboardCapture`, `reviewReminder`, `calendarSources`, `chatPlacement` all are — and it is
still first-party code compiled into the application. A plugin is a program on the user's
machine, handed exactly what its manifest declared. Conflating the two would make "turn a
switch off" and "run somebody's code" look like the same act, which is precisely what the
permission model exists to prevent.

### 4. Reclassifications this rule forces (evidence in the review)

| Capability | From | To | Because |
| :--- | :--- | :--- | :--- |
| Calendar subscription / ICS (`ADR-0037`) | L1 built-in | **L4 connector**, over an L1 fetch port | It needs the network and somebody else's format; it is a connector (`F-OI-003`) |
| Importers (`packages/orgdown-import`) | L1 library | **Split**: markdown/html/opml stay L1; `.docx`, Notion, Zotero tier move **L4** | The three everyday formats are the loop; other people's formats are plugins (`F-DP-003` US5) |
| Voice transcription's engine | L1 service | **Stays L1**, and becomes the first named **engine port** so a plugin can replace it | The dependency is heavy and local; the surface (record, transcribe) is the loop |
| Exporters | L0/L1 | **Stay core**; extra formats are L4 renderers | The five shipped formats are the output gate: deterministic, dependency-free, permission-free |
| SRS, flashcards, derivatives, audio, video | "plugin tier" (unbuilt) | **L4**, with their state in the text or a workspace carrier | Named tier becomes a rule: no knowledge lives in a plugin's private store (`ADR-0002`) |
| Rule-based auto-tagging (`F-IA-002`) | just built, L2 | **Stays L2** | No third-party dependency, needs to be instant and undoable, and the rule is written by the user rather than installed by them |
| Interface themes (`F-DP-003` US5) | promised as a plugin type | **Not possible under this model**; export themes (data) are L3 | A plugin cannot enter the process, and the interface is compiled CSS — the PRD's wording needs to say *export* themes |

### 5. The host gap that comes first

The review's ranking stands: **triggers and command registration before a marketplace.**
`onCapture`, `onCommand` and `onSchedule`, each obeying the existing discipline (propose →
the application writes, one process per run, a timeout, nothing handed over that the manifest
did not declare). Until they exist, a connector, an SRS plugin or an importer plugin cannot be
written at all, and the marketplace would be a shop with nothing on the shelves.

The rest of the order is in the review: per-plugin configuration, `engines`, one real example
plugin that runs in CI, uninstall (and an explicit "no updates, and here is why" in the UI).

## Consequences

* "Should this be a plugin?" has an answer that does not depend on who is asking: the four
  questions, and the ring table when they disagree.
* Five existing declarations become decisions: the calendar connector, the importer split, the
  transcription engine port, the exporter staying core, and interface themes being **out of
  reach** — the last one is a correction to the PRD rather than to the code.
* The plugin tier's future features (`orgdown-srs`, audio, video) inherit a constraint they
  did not have written down: their state belongs to the text or to a carrier beside the
  workspace, never to the plugin's own storage.
* **Named, not hidden**: no trigger, no configuration carrier, no `engines`, no example plugin,
  no uninstall, no per-plugin update story — the review lists each with its evidence, and §5 of
  it is the order they should be built in.
* Nothing in this record changes code. It draws a line the next plugin work has to respect,
  and it names the first increment (triggers + command registration + configuration + one
  example) whose acceptance is executable.

## Alternatives considered

* **Let the marketplace decide.** A registry with an install button would make "what is a
  plugin" a matter of what got published, and it is a hosted service with other people's code
  in it — the decision `ADR-0003` already deferred and `ADR-0050` §7 declined once.
* **Plugins as the app's own modules, loaded in-process** (a "built-in plugin" that is really
  a feature flag). Rejected in `ADR-0003` for the reason that still holds: same process, same
  tokens, same files — and it would blur "optional" into "pluggable" (§3).
* **A capability list without rings** (decide feature by feature, when it comes up). Rejected:
  that is how five features ended up labelled "plugin tier" with no rule behind the label.
* **Put the connectors in the host because the host already has the routes.** Rejected: the
  routes exist so that *this machine's* windows can reach the host (`ADR-0023`) — they are not
  a licence for the host to grow every integration. The host owns the port; the plugin owns
  the integration.
* **Make the exporters plugins for symmetry with the importers.** Rejected: the split in §4 is
  not symmetry, it is the output gate. A format the product promises must not depend on a
  program the user may not have installed.

## Compliance

* `docs/architecture/plugin-architecture-review.md` — the inventory with its evidence
  (`manifest.ts`, `registry.ts`, `run.ts`, `handler.ts`, `server.ts`, `PluginsSection.tsx`,
  the `F-DP-003` spec) and the per-feature table this record's §4 compresses.
* `docs/architecture/module-map.md`, the `F-DP-003` row — points at the review, so the map's
  "plugin tier" labels and this rule cannot drift apart.
* `apps/api/src/plugins/*.test.ts` — the four verbs and the boundary checks as they stand; the
  trigger work named in §5 has to keep them green and add its own.
* `pnpm verify` — the whole gate (this record adds documents only).
