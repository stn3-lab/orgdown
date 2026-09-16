# ADR-0002: Data Source of Truth and Storage Layering

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: All applications and packages in this monorepo
* **Supersedes**: the `ADR-0002 Block graph storage strategy (Org text + relational
  metadata)` backlog entry listed in `docs/architecture/system-overview.md`

## Context

OrgDown's product definition commits to data sovereignty: user knowledge must be
stored in an open, durable, plain-text format, with Org Mode as the first-class
target (`docs/product/zh-cn/PRD.md`, principles 1.4 and 2). The architecture
overview restates this as a design principle — *"Plain-text data (Org Mode) is
the source of truth; cloud sync augments but never replaces local control"*.

Two existing documents left the implementation ambiguous:

1. `docs/architecture/system-overview.md` described the content graph as
   *"Org Mode stored as plain-text with block-level metadata in
   SQLite/Postgres"*, which reads as though a database shares authority with the
   text.
2. `docs/product/zh-cn/features/F-DP-005.md` allows data to live on *"the local
   file system **or** a local database"* without saying which one is
   authoritative.

The ambiguity is not cosmetic. It decides whether a corrupted, deleted or
evicted index can cause permanent data loss, whether an external Org Mode tool
can read the workspace, and whether a browser-only build can honestly claim
local-first guarantees.

Supporting evidence that the text was always intended to be authoritative:

* `F-OE-003` states the storage rule plainly: *"All content is still stored as
  plain-text `.org` files."*
* `F-OE-001` section 4.1 requires block identity and attributes to be persisted
  **into the text** — headings through the standard `:PROPERTIES:` drawer
  (`:CUSTOM_ID:`/`:ID:`), non-heading blocks through `#+ATTR_ORG:` — precisely so
  the resulting file remains readable by other Org Mode tools.
* `F-TPM-CORE` defines task management as a *"dynamic data pivot / actionable
  view"* over existing content, where *"all task and project elements originate
  from or reference the user's existing content blocks"*. Tasks are therefore a
  projection, never a second store.

## Decision

**The plain-text workspace is the single source of truth for user content.
Everything else is a derived, disposable index.**

### 1. Authority is decided by one test

A store is the source of truth if and only if deleting it loses information. Any
store that can be reconstructed from the text without user-visible loss is a
derived index and may be deleted, corrupted or evicted at any time.

| Layer | Contents | Authoritative | Rebuildable |
| :--- | :--- | :--- | :--- |
| Workspace text | `.org` documents: body, headings, drawers, attributes, block IDs | Yes | n/a |
| Attachments | Binary assets referenced from text via `[[file:...]]` | Yes (separate carrier) | No |
| Configuration | App preferences, layout, plugin settings and plugin-owned data | Yes (separate carrier) | No |
| Derived index | Link graph, backlinks, full-text index, embeddings, task and project views | No | Yes, from the workspace |

Not every fact lives in a `.org` file. Attachments and configuration have their
own carriers, which is why the source of truth is the **workspace**, not "a
single `.org` file". What matters is that no *content* fact is authoritative
anywhere except the text.

### 2. Identity must survive deletion of the index

Block and document identity is persisted in the text, never only in a database.
If ids existed solely in a derived store, dropping that store would break every
`orgdown://doc-id/block-id` reference and the source-of-truth claim would be
false. This follows the storage strategy already mandated by `F-OE-001` 4.1.

### 3. Storage is reached through a port, not called directly

Application code depends on a `StoragePort` abstraction. The workspace text is
the same document regardless of which adapter serves it:

* `MemoryStorage` — tests only.
* `DirectoryStorage` — File System Access API over a real user-chosen directory.
  This is the only adapter that satisfies the sovereignty promise in a browser.
* `IndexedDbStorage` — offline cache and fallback. It MUST be treated as
  evictable, and the UI MUST disclose when it is the only store.
* `TauriFsStorage` — desktop shell adapter, added with the embedded client.

### 4. A browser-only deployment is not yet sovereign

`IndexedDB` and the origin private file system are origin-scoped, invisible to
the user, and may be evicted by the browser under storage pressure or by
clearing site data. A store the browser can silently delete cannot be the source
of truth. When the IndexedDB adapter is the only store, the product MUST say so
and MUST offer export; the sovereignty promise is fulfilled only by a granted
directory handle (`DirectoryStorage`) or the desktop shell.

### 5. Editor buffers are the authoritative text

For an open document, the editor's text buffer holds the authoritative
characters and the block model is a projection of it. Round-tripping is
therefore a hard requirement: for canonical text `t`, `serialize(parse(t)) ===
t`, and for any document model `d`, `parse(serialize(d))` deep-equals `d`.
A parser that silently normalises, reformats or drops content is a data-loss
bug, not a cosmetic one.

## Consequences

### Positive

* A user can delete the application, keep the folder, and lose nothing — the
  original promise of the product holds.
* External Org Mode tools remain first-class citizens: the workspace is
  readable without OrgDown.
* Indexing becomes cheap to reason about: rebuild whenever the index is suspect.
* Backup and sync reduce to moving files (subject to ADR-0004).

### Negative

* Derived features must tolerate an index that is missing or stale, and must be
  able to rebuild it in the background.
* Every write path needs a durable, atomic text write; a crash must not leave a
  half-written document. Adapters are responsible for atomic replace semantics.
* Queries that a relational schema would answer in one statement become text
  scans plus a derived index.
* Real-time collaboration and CRDT adoption become more constrained, because the
  text remains the merge target (see ADR-0004).

### Open tensions recorded, not resolved here

* `F-DP-002` offers optional local encryption. Application-level encryption of
  the workspace is in direct tension with "readable by other Org Mode tools".
  The default is therefore plain text, and local encryption must be an explicit,
  communicated trade-off. This belongs in the security baseline ADR.
* Timestamp representation inside the text is a separate, revisitable format
  decision tracked in `packages/orgdown-core/README.md`.

## Alternatives considered

* **Database as the source of truth, with text export on demand.** Rejected: it
  fails the durability and sovereignty principles, and makes the export format a
  lossy second-class citizen.
* **Dual authority — database and text both canonical, kept in sync.** Rejected:
  two authorities guarantee divergence, and conflict resolution becomes
  user-visible work.
* **Text as the source of truth, with block ids stored only in the index.**
  Rejected: index loss would orphan every block reference, contradicting
  `F-OE-001` 4.1.

## Compliance

* `packages/orgdown-core` owns parsing and serialisation and is covered by
  round-trip tests. Its test suite is the executable form of decision 5.
* Any new persisted store must be declared in this document as either
  authoritative or derived, with a documented rebuild path if derived.
* Pull requests that add a database, cache or index without a rebuild path
  should be rejected by review.
