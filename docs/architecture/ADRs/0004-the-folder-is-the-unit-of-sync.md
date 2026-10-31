# ADR-0004: The Folder Is the Unit of Sync

* **Status**: Accepted, amended by `ADR-0294` (whose changes the watch counts)
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: the workspace contract (`ADR-0002`, `ADR-0007`), the carriers
  (`shared/lib/storage`), `app/providers/use-external-change-watch.ts`, `ADR-0020` (modification
  time comes from the carrier), `ADR-0022` (history lives beside the workspace), `ADR-0039` (the
  shell owns the folder); `F-DP-005`, `F-OE-016`

## Context

The backlog asked one question — "local-first CRDT, or journal replication?" — and assumed we had to
publish something for two machines to talk to. Everything built since says otherwise:

* the workspace **is a directory of plain files** (`ADR-0002`), and every reader of a file in it is
  allowed: Emacs, `git`, a syncing folder, a text editor;
* the application writes through a carrier (`StoragePort`): a directory the user granted in a
  browser, the real folder in the desktop shell and the command line, or IndexedDB when there is no
  folder at all;
* writes from **outside** the application are expected, not exceptional, and they are *noticed*
  (`use-external-change-watch`: a fingerprint of the folder every fifteen seconds, plus on focus and
  on coming back to the tab, moving the same change counter an in-app write would);
* every write already goes through one place, and the note history keeps what a document looked like
  before (`ADR-0022`, `F-OE-016`).

So the transport question and the data question are separable, and we have already answered the
second one: **the truth is the file**.

## Decision

### 1. We do not implement a transport

There is no OrgDown account, no server of ours, and no sync protocol. Whatever syncs a folder —
iCloud Drive, Dropbox, Syncthing, a git remote, a USB stick — syncs an OrgDown workspace, because
the workspace is an ordinary folder. That is not a gap in the product; it is the product's promise
working.

### 2. We do not merge, and we do not invent a CRDT

A `.org` file has no merge base inside it, and a CRDT needs one of its own — a document model, or a
sidecar log — which would be the second source of truth `ADR-0002` refuses. What we owe the user is
not a merge algorithm but three properties, and all three are implemented:

* **Never show a stale file.** The folder is watched and any discrepancy moves the change counter
  everything else reads; external edits appear rather than waiting for a reload.
* **Never lose a change we accepted.** Writes go through the carrier and the history beside the
  workspace keeps what was replaced, so an overwrite is recoverable by the person who did it.
* **Say when a write came from elsewhere.** A change the application did not make is a fact the
  window states, not something it pretends did not happen: the watch announces it
  (`shared/lib/workspace/external-change.ts`) and the shell shows one line in the corner
  (`ExternalChangeNotice`) for eight seconds. Silence is the failure mode this bullet is about —
  text somebody was reading changes under them, and the honest answer is a sentence.
  **"Elsewhere" means elsewhere** (`ADR-0294`): the fingerprint is the user's `.org` text and never
  `.orgdown/`, and a difference that follows a write this window made is taken as its own, in
  silence. A watch that reported the reader's saves back to them was making a claim about authorship
  it could not support.

### 3. Two writers, one file: the person chooses, and the older one is history

If the same file is edited in two places at the same time — Emacs on one side, the application on
the other — the last write to reach the file wins. We cannot merge (there is no merge base), so what
we owe is not an algorithm but **the choice, made by the person, before anything is lost**:

* the application never silently adopts the file over a draft: the editor holds the draft, and the
  file's new content does not reach it;
* when the workspace watch notices a write while a draft is open, the note page says so where the
  draft is and offers the two answers a person actually has — **改用磁盘上的版本** (take the file,
  let the draft go) or **保留我的草稿** (keep writing) — `NotePage`'s 外部改动 banner;
* either answer is recoverable: a save snapshots the file's version *before* replacing it
  (`snapshot-storage.ts` wraps the carrier, so every write path is covered), and the draft that was
  abandoned was never saved to begin with, which the banner says.

Stated plainly because the alternative — a merge we cannot do, or a silent overwrite of somebody's
unsaved text — is a promise we cannot keep.

### 4. The trigger for revisiting this

Concurrent editing of **one document by two people at once**. When that is real, the answer is a
CRDT beside the file — a sidecar with its own log, which the file can be regenerated from — never a
database that replaces it. `docs/architecture/system-overview.md` lists that as an open question
and this ADR is what makes it a specific one.

## Consequences

* No sync UI, no login, no conflict dialog, no "workspace id". A user who wants two machines to
  agree uses the tool they already trust with their files.
* The carriers stay honest about their differences: a browser folder can be watched, IndexedDB
  cannot be touched by anything else and is therefore not watched at all.
* The risk is named rather than hidden: a simultaneous edit loses the older write unless the user's
  own recovery (history, `git`, the sync service's own conflict copies) is used.
* Anything that would need to know a workspace's identity across machines — selective sync,
  per-device state, presence — has no home yet, and would be its own ADR.

## Alternatives considered

* **A sync server and a document protocol.** The largest possible project, and it would need
  accounts: the opposite of `ADR-0002`'s promise that a workspace is a folder you own.
* **A CRDT layer under the files.** Every write would be a merge and every file a projection of a
  log; Emacs and `git diff` would become viewers of the projection rather than readers of the
  truth.
* **Three-way merge on plain files.** Requires a merge base per document; without one, it merges
  text that has no common ancestor and produces files neither writer wrote.
* **Watching only on focus.** Cheaper, and a window sitting open beside a syncing folder would
  quietly disagree with the disk; the same trap `ADR-0020` was written about.
* **Pretending the question is out of scope.** It is in scope — a second brain on two machines is
  the normal case — and the answer is "the folder is the unit", which is worth stating once.

## Compliance

* `apps/web/src/app/providers/use-external-change-watch.test.ts` — a fingerprint change moves the
  counter, a carrier without one is not watched, and the timer stops when the workspace goes away.
* `apps/web/src/features/external-change/components/ExternalChangeNotice.test.tsx` — nothing is
  shown until something changes; one announcement is one line that goes away on its own; a second
  write brings it back; it can be put away by hand.
* `apps/web/src/features/note-history/**` and `apps/web/src/shared/lib/workspace/snapshot-storage.*`
  — a replaced document is kept, which is the recovery path §3 relies on.
* `apps/desktop` — the shell hands the application the same folder it was pointed at
  (`ADR-0039`), so "sync" for the desktop build is exactly the folder's own sync.
* `pnpm verify` — the whole gate.
