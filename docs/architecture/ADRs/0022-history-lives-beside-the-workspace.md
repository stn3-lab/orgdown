# ADR-0022: History Lives Beside the Workspace, and Is Taken at the Port

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-012`, `F-OE-016`; `packages/orgdown-core`, `apps/web`

## Context

`F-OE-012` asks for version history. Until now the only way back was the
session's undo stack (`F-OE-016`), which means reopening the application — or
closing the laptop — ended every way back. For a plain-text workspace that is
the wrong shape: the text is the truth (`ADR-0002`), and the truth is easy to
overwrite by accident.

Three questions decide whether history is a feature or a liability:

1. **Where do versions live?** In the file, in the workspace, or in a store of
   our own?
2. **When is one taken?** Every keystroke, every save, on demand?
3. **How much is kept?** Forever, or a bounded number of versions?

## Decision

### 1. A version is the whole file, written beside the workspace

```text
.orgdown/history/notes/reading.org/2026-09-14T011500Z.org
```

Under `.orgdown/`, beside the workspace rather than inside it: history is a
convenience, not knowledge. Deleting that directory loses the ability to go
back, and nothing else — which is what keeps `ADR-0002` true (the notes are
still the only thing anybody needs to keep).

The file is stored **whole**, not as a diff or an edit script. Reading a version
then needs nothing but the text, and a version that can be read with `cat` is a
version that survives this application.

The document's own path becomes the directory, so one file's versions are
together and listing them is asking for one directory. The name carries the time
in a form that sorts as text: the newest version is the last name in the folder,
and no metadata is needed to find it.

### 2. Versions are taken at the storage port, before a change

The port is the one place every write goes through — saving a note, editing an
entry, applying an agent's rewrite, renaming a tag, an undo, a delete — so it is
the one place that can promise a version exists before the version is replaced.
Putting the rule in each writer would mean the newest writer is the one that
forgets.

Two moments are versioned, and they are the two ways a document stops existing
as it was: **before a write**, and **before a delete**. A document that does not
exist yet has no earlier version, and an empty snapshot would be a version
nobody wrote.

**A failed snapshot never blocks the edit.** History is a convenience; an edit
that fails because it could not be versioned is a worse outcome than an edit
with one version fewer.

### 3. Twenty versions per file, oldest pruned

Twenty is a number a person can read through, and it bounds the cost of history
at twenty times the workspace's text. The alternative — keeping the first
version of everything forever — turns a convenience into a liability, and
`ADR-0002` already says what the real archive is: the user's own backups, or a
version control system, which does this job better than we would.

### 4. Restoring is an ordinary write

A restored version goes back through the same repository call a manual edit
takes, so it lands in the session's undo history: a version put back by mistake
is one Cmd+Z away (`F-OE-016`). History is therefore a *source of text*, not a
second state of the document — there is no branching, no current-version marker
and no merge.

### 5. What this does not decide

* **Named versions** (`US-OE-012.1`): a milestone marker is a different act from
  a snapshot, and today's answer for it is "write it in the note".
* **Comparing two arbitrary versions** (`US-OE-012.4`): the panel compares a
  version against the current text, which is the question people actually ask.
* **Collaboration** (`US-OE-012.6`, `US-OE-012.7`): who made a version and who
  should be told are questions for the collaboration stage, which does not exist
  yet.
* **Persistence of the undo stack** (`F-OE-016`): undo is still per session.
  History covers the same need across sessions, and the two are deliberately not
  merged.

## Consequences

### Positive

* A deleted paragraph comes back, including a deleted note, and the way back
  works after a restart.
* Nothing about the notes changes: no `:UPDATED:` lines, no sidecar next to the
  note, no format anybody else has to understand.
* One rule at the port covers every writer, including the ones added later.

### Negative

* A workspace's footprint grows: up to twenty copies of each document's text.
  Bounded, but not nothing, and it is the user's disk.
* History is not synchronised with any care — it is a fallback store, and two
  machines may keep different sets. That is acceptable precisely because losing
  it costs only the way back.
* The twenty-version rule can drop the version somebody wanted, if they edited
  the same file more than twenty times since the good one. A version control
  system is the honest answer for that need, and this ADR says so.

## Alternatives considered

* **`git` underneath.** Excellent at this job and a heavy thing to require: it
  means a repository in the user's folder, a story about commits and conflicts,
  and behaviour that depends on a program we do not control. For a workspace
  somebody may sync with anything, a folder of files is the smaller promise.
* **A `:UPDATED:` line plus the file's own text.** Records when, never what.
* **Snapshots in the browser database only.** Loses them exactly when the
  browser evicts site data — the moment a user is most likely to need them.
* **Keeping every version.** Unbounded growth in a folder the user may sync,
  with no retention policy they can see.
* **Diff-based storage.** Smaller, and unreadable without this application.

## Compliance

* A version is a plain Org file the user could open, copy or delete by hand.
* Nothing is written into the notes themselves.
* Deleting `.orgdown/history/` loses history and nothing else.
* Restoring goes through the same write as a manual edit, and is undoable.
* No content leaves the machine.
