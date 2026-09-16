# @orgdown/orgdown-index

Derived indexes over the plain-text workspace.

Everything here is **rebuildable and disposable**: the text is the source of
truth, so deleting an index must lose nothing ([ADR-0002](../../docs/architecture/ADRs/0002-data-source-of-truth-and-storage-layering.md),
decision 1). Nothing in this package may become the only place a fact lives.

## What is here today

* `backlinks` — who references whom (`F-OE-009`).
* `tasks` — checkbox items gathered into open and done lists (`F-TPM-001`).
* `tags` — the tag vocabulary with counts (`F-OE-010`).
* `related` — what an entry is related to, and why (`F-IA-005`).

## What belongs here

Per [`docs/architecture/module-map.md`](../../docs/architecture/module-map.md),
this is the home for the retrieval layer: full-text and semantic search
(`F-IA-003`), backlinks and the graph (`F-OE-009`), the query evaluator
(`F-OE-014`), usage statistics (`F-DP-004`) and the task/project views derived
from content (`F-TPM-*`).

## Layering

This package does **not** parse Org Mode. `packages/orgdown-core` turns text
into facts (references, tags, structure); this package maps those facts into
lookup structures. That split is why it has no dependency on core and why it
stays trivially testable.
