# ADR-0020: A File's Time Comes From the Carrier, and May Be Missing

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-005`, `F-DP-005`; `apps/web` (storage port, note repository, notes list)

## Context

`F-OE-005` has been unable to order the note list by "what I touched last",
because OrgDown's files have no timestamp: an entry has `:CREATED:` and
`:UPDATED:` in its drawer, and a note has nothing. The feature document says so
and leaves the decision open — "the storage layer has to expose an mtime first,
and the directory and browser carriers do not agree".

They do not agree for a real reason. A granted folder has a file system that
knows when a file was written, and a browser database does not: it knows what
*we* last wrote to it. Those are different facts, and the question is what to do
about that rather than which one to pretend.

## Decision

### 1. The port answers when it can, and says so when it cannot

```ts
modifiedAt?(path: string): Promise<number | null>;
```

Optional, like `fingerprint`: a carrier that cannot tell the truth about a
file's time is not made to invent one. `null` means "no answer", and there is no
third state — an answer is milliseconds since the epoch or it is nothing.

### 2. Each carrier answers with what it actually knows

| Carrier | Answer | What it means |
| :--- | :--- | :--- |
| Granted directory | The file system's `lastModified` | Including edits made in another program (`F-DP-005`) |
| Browser database | The moment this application wrote the record | Writes from elsewhere do not exist there anyway |
| Memory | The moment this session wrote it | Tests and previews |

A record the browser carrier wrote before this existed is read as **no time**,
not migrated: the file is fine, and a guessed timestamp would put somebody's
notes in an order that is a fiction.

### 3. Nothing is stored in the file

A time is carrier metadata, not content (`ADR-0002`). Writing one into the note
would mean the application editing the user's text to record a fact that is not
theirs — the same reason `:CREATED:` on an entry is written once, by the entry
writer, and never maintained.

### 4. Ordering by time is a choice, and unknown times go last

The notes list is ordered by title unless the workspace asks otherwise
(`notesSort`), because a list that reorders itself the day a carrier learns to
tell time is a surprise. When it is ordered by time, a note whose time is
unknown sorts **after** the ones with a time, and ties fall back to the title.
"I do not know when this was written" is not "just now".

## Consequences

### Positive

* The list can answer "what was I working on", which is the question a note list
  is usually opened with.
* The directory carrier counts edits made in Emacs, so the answer is true for
  the workspace people actually keep.
* Nothing about a note's contents changes, and no file gains a field it did not
  have.

### Negative

* The same workspace can order slightly differently on two machines: the folder
  knows about a write that a browser database never saw. This is a consequence
  of one carrier knowing less, and is visible only as an order.
* Reading times costs one file read per note, so the list asks for them **only**
  when it is ordered by them.
* A browser workspace whose records predate this decision shows every note as
  unknown until each is written once. Ordering by title, which is the default,
  is unaffected.

## Alternatives considered

* **Write `:UPDATED:` into every note.** Changes the user's files to serve a
  view, and has to be maintained on every write path — including the ones that
  are not ours (`F-DP-005` is about exactly those).
* **Keep a side index of times.** A second store that can disagree with the
  files, rebuilt from nothing, for a fact the carrier already holds.
* **Ask the browser carrier to watch files.** It has no file system to watch;
  inventing a watcher would be inventing the answer.
* **Sort unknown notes first.** Friendly to a fresh workspace, and wrong the
  moment somebody has a hundred notes: it would bury everything that has a time
  under everything that does not.

## Compliance

* A time is never guessed and never stored in the user's text.
* An unknown time is reported as unknown rather than as the epoch or as now.
* Reading times is opt-in per view, so a list that does not need them does not
  pay for them.
* Losing every time costs an order, not knowledge.
