# ADR-0318: A Chat Shell Does Not Own OrgDown's Runtime

* **Status**: Accepted
* **Date**: 2026-11-02
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/features/universal-chat/`,
  `apps/web/src/features/ai-search/components/WorkspaceAnswerCard.tsx`,
  `docs/product/zh-cn/features/F-IA-009.md`,
  `docs/research/references.md`

## Context

OrgDown's docked conversation shares the window plane with the rail and work
card: it draws no second card or divider (`ADR-0317`). Its long-term execution
model is different from the current one. OrgDown will not build and maintain its
own general-purpose agent harness. It will connect mature external harnesses
such as T3 Code and OpenDesign and present their runs inside OrgDown.

T3 Code is useful evidence for the interaction structure: a stable transcript,
streaming work log, tool and approval rows, and a composer outside the message
list. It is not a packaged chat shell; its application composes those surfaces
from its own React components and contracts.

`assistant-ui` is the strongest headless UI candidate if OrgDown needs reusable
thread, message and composer primitives. It is not a harness and does not
replace the external runtime. It also assumes a message/run model that must be
mapped from each harness rather than treated as universal.

## Decision

### 1. External harnesses own execution

An external harness owns model selection, execution, streaming, tool calls,
cancellation and any harness-specific approval workflow. OrgDown must not
reimplement those behaviours in its chat shell.

The target is a supported set of named harnesses, not a promise that every
harness is compatible. Adding a harness means adding and measuring an adapter,
not weakening the boundary until one caller happens to work.

### 2. OrgDown owns the product state

OrgDown owns:

* workspace and page context selection;
* which material the user attached or removed;
* local file and note reads/writes;
* the canonical transcript persisted under `.orgdown/ai/chats/`;
* source attribution and save/append actions;
* the final visual language and accessibility contract.

The harness may produce a run. It does not become the source of truth for
OrgDown conversations, workspace permissions or document writes.

### 3. A canonical event model separates UI from harness

The UI consumes one OrgDown event vocabulary. Each harness adapter translates
its native stream into that vocabulary and declares unsupported capabilities.
The minimum adapter surface is:

* `send` with prompt, conversation and selected workspace context;
* `subscribe` for canonical run events;
* `cancel`;
* capability flags for streaming, tools, approvals, attachments, branching and
  usage reporting.

Canonical events cover run start, text deltas, tool calls and results, approval
requests, artifacts, completion, failure and cancellation. Unknown harness
events are retained as diagnostic metadata or ignored explicitly; they never
silently become model prose.

Every adapter must:

1. preserve OrgDown's source attribution rather than trusting model-authored
   citations;
2. report unsupported capabilities instead of pretending they exist;
3. keep harness-specific state inside the adapter;
4. make cancellation idempotent from the UI's point of view;
5. leave persisted OrgDown turns valid when a harness disappears or changes.

### 4. `assistant-ui` is a headless UI candidate, not the harness

When the conversation outgrows the current turn list, evaluate
`assistant-ui` first for headless `Thread`, `Message` and `Composer`
primitives. Any adoption must:

* map the canonical event model through a runtime adapter;
* keep OrgDown persistence and write actions outside the library;
* redraw all visible elements from OrgDown tokens and components;
* import no assistant-ui theme.

No chat component dependency is added in this change.

### 5. The current turn model remains until the adapter exists

`ChatPanel` continues to use the local agent bridge through `useChatAsk` during
this slice. The conversation remains OrgDown turns with question, answer,
sources and save/append actions. The adapter boundary is the design constraint
for the next harness integration, not a reason to fork the existing UI now.

## Consequences

* OrgDown can replace a harness without replacing its conversation UI, persisted
  transcript or workspace context model.
* Harness-specific tool and approval semantics stay in adapters.
* Some harness capabilities will be unavailable through the common UI until an
  adapter maps them.
* The product must state its supported harness set and capability matrix rather
  than claim universal compatibility.
* The visual language remains OrgDown's even when the execution engine is
  third-party.

## Alternatives considered

* **Build and maintain an OrgDown harness.** Rejected: it duplicates mature
  execution infrastructure and makes the workspace product own an unbounded
  runtime problem.
* **Adopt a styled chat application wholesale.** Rejected: it imports another
  product's runtime, persistence and visual language.
* **Treat `assistant-ui` as the harness.** Rejected: it is a UI/runtime adapter
  surface, not the process that executes agent work.
* **Promise compatibility with every harness.** Rejected: event and approval
  semantics differ. Named, tested adapters are honest; universal translation is
  not.
* **Let model prose carry source metadata.** Rejected: sources must be written by
  the application from what it actually provided and read.

## Compliance

* `ChatPanel.tsx` keeps the composer outside the transcript and draws on the
  shared window plane.
* `WorkspaceAnswerCard.tsx` remains the answer, source and save/append surface.
* `F-IA-009` states the external-harness boundary and supported-capability rule.
* `docs/research/references.md` records the T3 Code and assistant-ui evidence.
* A future harness must add a canonical adapter and its tests before the UI
  consumes its native events directly.
