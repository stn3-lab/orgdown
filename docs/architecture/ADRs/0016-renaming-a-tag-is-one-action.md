# ADR-0016: Renaming a Tag Rewrites Every File, as One Action

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-010` (tags), `F-OE-016` (undo); refines ADR-0002

## Context

A tag is not stored anywhere. It is a word in the files — `#工作` in an entry,
`:工作:` at the end of a heading — and the vocabulary, the filters and the link
between them are all derived from reading those files (`ADR-0002`).

That makes renaming a tag the one organising action a plain-text workspace
cannot do for itself: there is no row to update. The user can search for the tag
and edit every file by hand, which is both tedious and the kind of edit that
quietly damages a file nobody meant to touch.

The undo stack, meanwhile, stored one write per step. A rename touches every
file that carries the tag, so it would have become N steps: stepping back would
undo one file and leave the workspace in a state that never existed — half
renamed, half not.

## Decision

**A tag rename rewrites every file that carries the tag, and the whole thing is
one history step.**

* The stack stores **actions** (`UndoStep`), each holding the writes it made.
  `record` adds a one-write action; `recordAll` adds a batch. Undo and redo
  apply a whole action, in the order it happened.
* `renameTagsIn` rewrites only tag tokens, by position, in both spellings. Every
  other byte of every file comes back identical.
* Matching is by **path segment**: renaming `工作` renames `工作` and
  `工作/项目A`, and leaves `工作笔记` alone. A character prefix would rename
  something nobody asked about.
* The vocabulary is where the action lives, and it says what it will do before
  it does it (a tag is a word in the files) and what it did afterwards (how many
  files changed).
* A file that does not carry the tag is not written at all, so a rename that
  finds nothing leaves no history step and touches no timestamp.

## Consequences

### Positive

* The one action a database gets for free — "rename this tag" — exists in a
  workspace that has no database.
* Undo means what the user did, not what the filesystem did: one keystroke puts
  every file back.
* Batch writes are now expressible, which other features will need (splitting a
  note, merging tags, moving a subtree between files).

### Negative

* A rename reads and rewrites the whole workspace's text files. That is cheap
  for a journal and linear in the size of the workspace, and it happens only
  when the user asks.
* The files it rewrites are, by definition, files the user did not open. The
  confirmation says so, the change is one undo step away, and `只做该做的改动`
  is enforced by tests — but the risk is real and it is the reason the action
  reports the number of files it touched.
* A tag written inside a `#+begin_src` block is renamed too. That is consistent
  with the rest of the application, which already counts such a `#tag` in the
  vocabulary and finds it by search; treating the two differently would be the
  surprising behaviour.
* Renaming is not merging: two tags that should become one are two renames, and
  the second one may collide with the first. Merging needs its own record.

## Alternatives considered

* **Record one write per step and let the user press undo N times.** Rejected:
  it leaves the workspace in a state that never existed, which is the one thing
  undo must never do.
* **Keep a tag index and rewrite only through it.** Rejected: a tag is a word in
  the file (`ADR-0002`); an index that could disagree with the files would make
  "renamed" and "actually renamed" two different things.
* **Tell the user to search and replace by hand.** Rejected: that is the status
  quo, and it is exactly how a workspace gets a half-renamed tag.
