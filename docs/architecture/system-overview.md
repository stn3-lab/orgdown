# OrgDown System Architecture Overview

## Scope & Audience

This document distills the top-level architecture for OrgDown across its full product vision, spanning inbox capture, knowledge organization, AI-assisted creation, task/project management, learning workflows, collaboration, and platform extensibility. It targets:

- Product & engineering leadership aligning roadmap and architectural runway.
- Domain owners defining feature slices with shared platform primitives.
- Contributors authoring ADRs, subsystem designs, and implementation plans.

It complements scenario-specific documents such as `system-overview-workflow.md` by providing the big-picture map that all MVPs should inherit from.

## Design Principles

1. **Second Brain First** — Every capability should reinforce capture → organize → output loops with minimal cognitive load.
2. **Silent Intelligence** — AI works in the background; user-initiated interactions remain deterministic and reversible.
3. **WYTIWYG Editing** — Core editing experience decouples freeform thinking from final structure; local-first files handle formatting.
4. **Local-first Sovereignty** — Plain-text data (Org Mode) is the source of truth; cloud sync augments but never replaces local control.
5. **Composable Platform** — Features are delivered as plugins/workflows atop a shared content graph, task engine, and automation fabric.
6. **Secure by Default** — Encryption, permissions, and auditability are baseline concerns, not afterthoughts.
7. **Progressive Enablement** — Architecture must run on a single-device offline setup while scaling to multi-tenant cloud deployments.

## Domain Landscape

| Domain | Responsibilities | Primary Artifacts |
| --- | --- | --- |
| Capture & Ingestion (`F-CI-*`) | Inbox, quick capture, importers, OCR, email/voice integration | Inbox entries, raw attachments |
| Core Content Graph (`F-OE-CORE`, `F-OE-001`-`016`) | Block-based authoring, WYTIWYG editor, metadata, linking | Org blocks, block links, block metadata |
| Workflow & Automation (`F-OE-007`, `F-IA-*`) | Template-driven creative flows, AI orchestration, background jobs | Workflow definitions (DSL), job instances, AI outputs |
| Knowledge Intelligence (`F-IA-*`) | Semantic search, auto-tagging, insights, recommendations | Embeddings, classification labels, insight logs |
| Task & Project Management (`F-TPM-*`) | Task extraction, scheduling, goal tracking, time logging | Tasks, projects, goals, time entries |
| Export & Integration (`F-OI-*`, `F-CS-*`) | Publishing, connectors, collaboration, sharing | Export manifests, share links, collaboration threads |
| Data Platform (`F-DP-*`) | Sync, storage, encryption, plugin runtime, permissions | Workspace stores, sync manifests, encryption keys |

Each domain exposes APIs/events to the others via shared platform services described below.

## Layered Architecture

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Presentation Layer                                                         │
│  - Web app (React + Vite + Tailwind)                                       │
│  - Desktop shell (Tauri/Electron)                                          │
│  - Mobile companion (future)                                               │
│  - CLI/Automation interfaces                                               │
├───────────────────────────────────────────────────────────────────────────┤
│ Application Services                                                       │
│  - Content service (block graph, query DSL)                                │
│  - Workflow orchestrator (jobs, AI pipelines)                              │
│  - Task/project service                                                    │
│  - Search & insight service (semantic index, retrieval)                    │
│  - Export/publishing service                                               │
│  - Collaboration service                                                   │
├───────────────────────────────────────────────────────────────────────────┤
│ Platform Foundation                                                        │
│  - Plugin runtime & capability registry                                    │
│  - Event bus & automation triggers                                         │
│  - Identity, authn/z, workspace scoping                                    │
│  - Sync & replication engine                                               │
│  - Storage abstraction (local, cloud, encrypted)                           │
│  - Observability, configuration, feature flags                             │
├───────────────────────────────────────────────────────────────────────────┤
│ Infrastructure                                                             │
│  - Node.js services + workers (TypeScript)                                 │
│  - Rust/Go specialized workers                                             │
│  - Datastores (SQLite/Postgres), object storage, search indices            │
│  - Messaging (Redis/NATS), queueing (BullMQ)                               │
│  - Deployment targets (local, container, cloud)                            │
└───────────────────────────────────────────────────────────────────────────┘
```

### Workspace package boundaries

The monorepo keeps three shared libraries beside the runnable applications:

* `packages/orgdown-core` — the Org contract: parsing, line-range editing, tasks,
  clocks, links and the journal/note file formats. It has no UI and no storage.
* `packages/orgdown-index` — the rebuildable derived index: search, the query
  engine, the link graph and the task list. Deleting it loses nothing.
* `packages/design-tokens` — the Tailwind v4 theme tokens every surface reads.

`apps/web` owns everything that is only true of this application, including its
code-highlighting engine (`src/shared/lib/code-highlight/`) and the Org corpus
and demo workspace its tests and development seeds read
(`src/test-fixtures/`). Those last two used to be workspace packages; they were
folded into the app once `apps/web` was their only consumer, so there is no
package boundary to keep in step for a single reader.

## Platform Capabilities

### Content Graph & Storage

- Source of truth: the plain-text workspace (`Org Mode` documents). See [`ADR-0002`](./ADRs/0002-data-source-of-truth-and-storage-layering.md).
- Derived indexes (SQLite/Postgres block graph, backlinks, full-text search, embeddings) are disposable and rebuildable from the workspace; they never hold content that the text lacks.
- Attachments and media stored in object storage (local FS, S3-compatible) with metadata references in the content graph.
- History & versioning captured via append-only change logs; diff engines enable block-level conflict resolution.

### Workflow Runtime & Plugins

- Declarative workflow DSL describes nodes, edges, inputs/outputs, and AI/tool invocations.
- Orchestrator executes workflows using queue-backed jobs, allowing parallelism, retries, and human approval gates.
- Plugin registry (signed manifests) exposes APIs for:
  - UI contributions (slash commands, panels, templates).
  - Backend hooks (workflow nodes, local capture and agent handlers).
  - Data processors (auto-tagging, sync adapters).
- Capability sandboxing enforces least privilege; plugins request scoped permissions (content read/write, external HTTP, AI usage, etc.).

### AI & Intelligence Fabric

- Intelligence is delegated to the user's own local agents (Codex CLI, Claude
  Code, …) through the local agent bridge, which holds no credentials
  (`ADR-0008`). OrgDown owns the prompts and the surrounding workflow, not the
  model or the bill.
- Retrieval infrastructure maintains embeddings and semantic caches (Faiss/pgvector/Redis Stack).
- Insight engine listens to user actions and workflow outputs to surface recommendations via event bus.
- Cost visibility comes from the agent the user chose; OrgDown never meters a
  provider account of its own.

### Sync, Security & Compliance

- Sync engine supports:
  - Local-only (single device) mode using SQLite/FS.
  - Peer-to-peer or cloud relay synchronization (CRDT/OT for blocks, queue-based for workflow jobs).
  - Conflict detection/resolution mechanisms, with human-in-the-loop reconciliation for complex merges.
- Security baseline:
  - Envelope encryption for at-rest data; keys stored locally or via secure enclave.
  - Workspace-level RBAC with optional per-block access controls and share link capabilities.
  - Audit logs capturing sensitive operations (workspace writes, AI invocation).

### Observability & Operations

- Unified logging (`pino`), distributed tracing (OpenTelemetry), metrics (Prometheus) feeding dashboards.
- Feature flagging via config service, enabling progressive rollout of new workflows/plugins.
- Automated health checks, self-healing workflows (retry, dead-letter queues), and escalation policies.

## Runtime Modes

| Mode | Description | Key Differences |
| --- | --- | --- |
| **Local Solo** | Single device state, offline-first | SQLite + FS storage, optional background workers, no external auth |
| **Connected Solo** | Cloud sync for the same user/device set | Hosted relay service, encrypted sync queue, cost monitoring |
| **Team Cloud** | Multi-tenant SaaS with collaboration | Managed Postgres, K8s workers, centralized auth, RBAC, shared media cache |
| **Embedded Client** | Desktop app bundling orchestrator/workflows | Node/Rust sidecars, on-device plugin runtime, local AI inference (optional) |

Architecture decisions must keep the lowest mode as the baseline while allowing additive services for higher modes.

## Quality Attributes

- **Performance**: Block queries < 200 ms, workflow orchestration responsive to human gates in < 1 s, auto-edit pipeline SLA tracked separately.
- **Scalability**: Support 50k notes / 1 GB text per workspace, 100 GB attachments, 10 concurrent workflows.
- **Reliability**: MTBF > 100 h for core services; zero data loss with journaled writes and backups.
- **Usability**: WYTIWYG editor accessible with keyboard-only interactions; AI suggestions reversible.
- **Security & Privacy**: Encryption and consent-driven AI usage; compliance targets (GDPR) documented.

## Architectural Roadmap

1. **Foundational Runway (Now → MVP)**
   - Deliver AI video workflow orchestrator (documented separately).
   - Establish plugin registry MVP (internal plugins only) and workflow DSL v0.
   - Implement block graph service + Org storage unified schema.
   - Stand up observability stack & cost telemetry.

2. **Platform Hardening (Post-MVP)**
   - Launch sync engine alpha (local ↔ cloud), add encryption + key management.
   - Introduce task/project service integrated with content graph.
   - Broaden local-agent routing (choose among the agents installed on this
     machine) and cache agent answers.
   - Document and enforce plugin security model; open plugin API to trusted partners.

3. **Collaboration & Ecosystem**

    - Real-time co-editing, comment streams, shared workspaces.
    - Marketplace for plugins/workflows with signing and billing.
    - Offline-first desktop packaging with optional on-device models.
    - Advanced analytics and insight surfaces (dashboards, retrospectives).

## Documentation & ADR Backlog

**This section was written before `docs/architecture/ADRs/` existed, and its list
had gone stale** — of the records it recommended, `ADR-0002`–`0007` are all
accepted, and the one it put first (an orchestrator runtime, "Node + BullMQ") was
**never written up as a record at all**: the orchestrator is not what this product
turned out to need. The live indexes are:

* **decisions**: [`ADRs/README.md`](./ADRs/README.md) — the 30 core records, in
  order, with what supersedes what. The 318 historical records numbered
  `0002`–`0349` were consolidated and pruned; they remain in git history, and
  new records continue from `0350`;
* **work not yet done**: [`../product/zh-cn/backlog.md`](../product/zh-cn/backlog.md)
  — one row per idea, with its state, the record it rests on, and what done looks
  like. That is the register the product goal is planned from.

The overview's own open questions (§ below) are still open where they do not
contradict an accepted record: hybrid AI strategy has a partial answer in
`ADR-0008` (the user's own agent is the default), and a plugin sandbox has a
deliberate non-answer in `ADR-0003` §2 ("we do not pretend to sandbox").

## Open Questions

- Preferred CRDT/OT approach for block synchronization and conflict resolution?
- Minimum viable plugin sandbox: WASM, Node VM, or containerized workers?
- Strategy for hybrid AI (cloud vs on-device) to balance cost, privacy, and latency?
- Governance model for workflow templates: versioning, sharing, community contributions?
- How to unify pricing/billing signals across AI usage, storage, and premium workflow packs?

---

_This document should be reviewed quarterly or whenever major architectural decisions (new domains, deployment models, or regulatory requirements) are proposed._
