# OrgDown AI Video Workflow System Overview

> **Status: deferred.** The plan of record is the PRD main line —
> capture → edit → organise → retrieve → output → silent intelligence —
> as tracked in `docs/architecture/module-map.md`. This document is kept as a
> reference for the video workflow should it be picked up again, not as the
> current build order.

## Scope

This document captures the current architecture baseline for the AI-driven video production workflow MVP. It focuses on the backend orchestrator, the web-based workflow canvas, supporting infrastructure, and third-party integrations that enable the templated creative pipeline from configuration to initial cut export.

## Architecture Snapshot

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                               Web Client (React)                          │
│  - Workflow canvas (XYFlow)                                               │
│  - Node inspector / parameter forms (react-hook-form + zod)               │
│  - Task state store (zustand/xstate)                                      │
│  - Media library + preview player                                         │
│  - SSE/WebSocket bridge                                                   │
└───────────────▲───────────────────────────────────────────────────────────┘
                │ REST/tRPC + SSE/WebSocket
                │
┌───────────────┴───────────────────────────────────────────────────────────┐
│                   Orchestrator API (Node.js + Fastify)                    │
│  - Workflow instance & node state machine (Prisma/Postgres)               │
│  - Task scheduling / dependency resolver                                  │
│  - BullMQ job submission & monitoring                                     │
│  - Auth, rate limiting, audit logging                                     │
└───────────────┬───────────────────────────────────────────────────────────┘
                │ enqueue/dequeue jobs
┌───────────────┴───────────────────────────────────────────────────────────┐
│                            Redis (BullMQ)                                  │
│  - Job queues per pipeline stage                                          │
│  - Retry, backoff, dead-letter channels                                   │
└───────────────┬───────────────────────────────────────────────────────────┘
                │ spawn workers
┌───────────────┴───────────────────────────┐      ┌────────────────────────┴───────────────┐
│          Task Workers (Node 1st pass)     │      │     Specialized Workers (Rust/Go)       │
│  - Outline & script generation            │      │  - FFmpeg/Auto-Editor video assembly    │
│  - Visual keyword extraction              │      │  - Heavy audio analysis (future)        │
│  - TTS + timestamp orchestration          │      │  - Optional future GPU/offline tasks    │
└───────────────┬───────────────────────────┘      └────────────────────────┬───────────────┘
                │ REST/gRPC/SDK calls                                       │
┌───────────────┴───────────────────────────────────────────────────────────┐
│                      External AI & Media Services                          │
│  - LLM provider (OpenAI/DeepSeek)                                          │
│  - TTS (ElevenLabs/Azure)                                                  │
│  - ASR w/ timestamps (AssemblyAI/Whisper+Gentle)                           │
│  - Stock footage APIs (Artgrid/Storyblocks/Pexels)                         │
└───────────────┬───────────────────────────────────────────────────────────┘
                │ upload/download
┌───────────────┴───────────────────────────────────────────────────────────┐
│                   Storage & Observability Layer                            │
│  - Postgres (workflow metadata, task logs)                                │
│  - S3-compatible object store (MinIO/Cloud)                               │
│  - CDN/Edge cache for media previews                                      │
│  - Prometheus/OpenTelemetry + Grafana/Sentry                              │
└────────────────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

### Web Client (`apps/web`)

- Renders the fixed workflow template using `@xyflow/react` and visualizes node status transitions.

## MVP Objectives & Non-Goals

### Objectives (Must-have)

- Deliver the end-to-end "YouTube 科普视频" workflow from configuration to initial cut export within a single workspace.
- Provide deterministic node states (待命 → 处理中 → 待审核/已完成) and user-controlled approval gates (outline/script lock, export trigger).
- Support automated generation of outline, script, visual keywords, TTS, timestamps, footage harvesting, and auto-edit assembly with manual override in the preview stage.
- Expose observability for each node (latency, retries, error logs) to unblock debugging during MVP delivery.

### Non-Goals (Deferred)

- Dynamic workflow authoring, marketplace distribution, or user-defined DSL editing UI.
- Real-time multi-user collaboration, task/project linkage, or knowledge graph synchronization.
- Offline-first packaging beyond basic desktop bundling (advanced sync/encryption deferred to platform roadmap).
- Automated background music, subtitles, advanced color grading, or Studio hand-off automation (beyond `.otio`/`.prproj` skeleton export).
- Hosts parameter forms (configuration node) and review panels (outline, script, media, preview).
- Subscribes to orchestrator status events via SSE/WebSocket to drive real-time UI updates.
- Provides media library browsing, simple drag-and-drop replacement, and inline preview of generated audio/video assets.

### Orchestrator API (`apps/api`)

- Built with Fastify (or Nest + Fastify adapter) and TypeScript to align with the existing stack.
- Exposes REST/tRPC endpoints for workflow creation, node state transitions (lock/approve), and asset retrieval.
- Persists workflow instances, node statuses, and task execution logs using Prisma + Postgres.
- Resolves node dependencies and enqueues BullMQ jobs when upstream requirements are satisfied.
- Implements authentication, per-user quotas, and audit logging to support future multi-tenant needs.

### Job Queue & Workers

- **Redis + BullMQ** provide durable queuing, retry strategies, and rate limiting for each workflow stage.
- **Node-based workers** (first iteration) handle I/O-bound tasks: prompt engineering, LLM requests, metadata formatting, external API orchestration.
- **Specialized workers** reserved for CPU-intensive or latency-sensitive processing:
  - Rust via `napi-rs` or a standalone gRPC service for FFmpeg/Auto-Editor video assembly.
  - Optional Go services for streaming workloads or if simpler deployment binaries are desirable.
- Workers stream progress and structured outputs back to the orchestrator, which persists results and emits status updates.

### External Integrations

- **LLM providers** generate outlines, scripts, and visual keyword descriptions using prompt templates tied to the workflow template.
- **TTS engines** render the locked script into WAV audio; the orchestrator records voice model metadata and handles caching.
- **Timestamp services** transform audio into sentence-level timing (JSON) used by auto-edit logic.
- **Stock libraries** fetch footage based on generated keywords; assets are cached and tagged for quick retrieval.

### Storage & Observability

- **Postgres** anchors the workflow state machine, storing node payloads, job references, and audit trails.
- **S3-compatible storage** (MinIO locally, cloud bucket in production) houses audio, video, JSON metadata, and exported project bundles.
- **Caching/CDN** (Redis TTL buckets or edge cache) accelerates media preview delivery.
- **Telemetry stack** combines `pino` logs, Prometheus metrics, OpenTelemetry traces, and Sentry error reporting.

## Data Flow (AI Video Workflow Template)

1. **Configuration Node**: User submits topic, audience tags, style, keywords, and tone. Orchestrator validates via `zod`, persists node data, enqueues `OutlineJob`.
2. **Outline Generation**: LLM worker crafts Markdown outline → stored in Postgres/S3 → node moves to `pending_review` and UI receives update.
3. **Outline Lock**: User approves outline; orchestrator fan-outs `ScriptJob` and `VisualKeywordJob` in parallel.
4. **Script Generation**: LLM expands outline according to brand tone; output locked by user to trigger audio pipeline.
5. **Visual Keywords**: LLM produces tagged keyword list for stock footage search; orchestrator enqueues media fetch job.
6. **TTS + Timestamp**: TTS worker generates WAV; timestamp service returns sentence/word-level JSON synced to audio asset.
7. **Media Harvesting**: Media worker queries stock APIs using keyword metadata, normalizes footage metadata, and stores preview URLs.
8. **Auto Editing**: When both audio timestamps and media library are ready, video assembly worker slices footage using FFmpeg or Auto-Editor, aligns clips to speech segments, and stitches an initial cut along with OTIO/metadata manifest.
9. **Preview & Export**: UI streams generated MP4 for review, supports lightweight adjustments, then triggers export (MP4 and optional `.otio` / `.prproj`). Results and logs are archived.

- **Content Graph Integration**: Workflow inputs/outputs reference Org blocks via stable IDs; outline/script nodes write back Markdown + metadata for future graph ingestion. Until block APIs are ready, data persists in workflow tables with migration hooks defined.
- **Plugin & Workflow Runtime**: Treated as an internal plugin using the platform workflow DSL (ref: pending `ADR-0003`). MVP hardcodes template configuration but records manifest metadata for eventual publishing.
- **Event Bus Hooks**: Node transitions emit events (`workflow.node.updated`, `workflow.asset.ready`) to the platform bus. For MVP, events fan out to the web client and simple logging; downstream consumers (task engine, insights) subscribe when available.
- **Security & Workspace Boundaries**: All resources keyed by workspace ID. Media assets inherit workspace ACLs; signed URL service enforces TTL + scope. Future RBAC extensions attach to the same identifiers without changing the workflow schema.
- **Sync Compatibility**: Local-first mode stores workflow state in SQLite; replication journal mirrors to cloud when sync engine (see `ADR-0004`) ships. MVP operates in single-tenant mode but records change events for later replication.

| Mode | MVP Support | Notes |
| --- | --- | --- |
| Local Solo | ✅ | Docker Compose (Postgres, Redis, MinIO); Node workers run via `pnpm dev:api`. Sync disabled; assets stored locally. |
| Connected Solo | ⚠️ Later | Requires sync relay + encryption (depends on platform `ADR-0004/0005`). Workflow already emits change events for future replication. |
| Team Cloud (Hosted) | ⚠️ Later | Kubernetes/Nomad deployment; use managed Redis/Postgres, S3/GCS, CDN. Multi-tenant isolation via workspace ID, rate limiting, quota enforcement. |
| Embedded Desktop | ⚠️ Later | Electron/Tauri bundling orchestrator. Needs lightweight Redis/SQLite bundling and on-device TTS/FFmpeg packaging. Non-blocking for MVP but design keeps sidecar interfaces consistent. |

## Tooling Portfolio (MVP Selection)

| Layer | Component | Rationale |
| --- | --- | --- |
| Canvas UI | `@xyflow/react` (MIT) | Mature graph editor with node/edge controls, fits Tailwind + React 18. |
| Forms/Validation | `react-hook-form`, `zod` | Declarative schema validation, shared types with backend via `@trpc/server` or REST DTOs. |
| State Management | `zustand` (with middleware) | Lightweight store for node state snapshots; can swap to XState later. |
| API Layer | Fastify + `@fastify/websocket`/SSE, optional `tRPC` | High-performance HTTP + easy schema sharing. |
| Database | Postgres + Prisma | Relational schema for workflows, metadata, audit logs; Prisma integrates with TypeScript. |
| Queue | Redis + BullMQ | Proven delayed/retry semantics, integrates with Node workers. |
| Logging/Observability | `pino`, `prom-client`, OpenTelemetry SDK, Sentry (optional) | Structured logs, metrics, tracing for node-level visibility. |
| AI Providers | `openai` (or `@deepseek/sdk`), prompt templates via internal library | Stable SDKs, easy streaming responses. |
| TTS | `elevenlabs` Node SDK (fallback Azure Speech) | High-quality voice cloning, manageable API. |
| ASR/Timestamps | `assemblyai` Node SDK (or Whisper + `gentle` aligner) | Sentence-level timestamps; fallback path defined for self-hosting. |
| Video Assembly | `auto-editor` CLI + FFmpeg (invoked via child process), `@aws-sdk/client-s3` for asset IO | Automates cut matching; FFmpeg ensures deterministic outputs. |
| Media Search | `storyblocks-api` (REST) + caching layer, pluggable provider abstraction | Rapid access to stock media; design allows swapping providers later. |
| Object Storage | MinIO (dev) / S3-compatible (prod) | Unified API, supports presigned URLs. |
| Desktop Runtime | Electron/Tauri + Node sidecar (future) | Aligns with platform desktop strategy; not required for MVP but interfaces defined. |

## Security & Compliance

- API authentication tokens scoped per workspace; secrets stored in a Vault-backed secrets manager.
- Rate limiting on AI endpoints to cap cost exposure; request/response payloads redacted in logs to protect user content.
- All media assets processed through signed URLs with short TTL; background cleanup tasks enforce retention policies.
- Observability exports (logs, traces, metrics) ensure PII stripping before leaving workspace boundary.
- Long-term roadmap includes optional end-to-end encryption for on-device workflows and GDPR-compliant data export/delete operations.

## Future Enhancements (Post-MVP)

- **Dynamic workflow templates**: Open authoring UI + versioned manifests once platform plugin marketplace is live.
- **Collaboration hooks**: Real-time presence, comments, shared review notes syncing via event bus.
- **AI provider abstraction**: Provider registry, caching, local model support tied to `ADR-0003` outcomes.
- **Advanced observability**: End-to-end trace UI, node heat maps, cost dashboards (integrates with platform telemetry service).
- **Cost controls**: Budget guardrails, alerting, and per-node cost projections.
- **Enhanced outputs**: Background music, subtitles, adaptive formatting for multiple channels.

## Open Questions

- What SLA / latency target do we commit to for auto-edit generation (affects worker scaling strategy and hosting costs)?
- Which stock media providers will be supported at launch, and how do we manage licensing/quotas per workspace?
- Do we require WebRTC or streaming preview for renders longer than 3 minutes, or is progressive download sufficient for MVP?
- How will offline desktop mode authenticate when disconnected—cached credentials or per-device tokens (ties to `ADR-0005`)?
- When content graph APIs arrive, what migration path moves persisted outline/script data into shared block storage?
