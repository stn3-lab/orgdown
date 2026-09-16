# ADR-0017: Merging a Tag Is a Rename With a Target

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-010` (tags); refines ADR-0016

## Context

ADR-0016 gave a tag rename a single undo step and ended with a note that
"renaming is not merging: two tags that should become one are two renames, and
the second one may collide with the first".

The collision it warned about is the point. A tag is not a row in a table; it is
a word in the files. Renaming `读书` to `方法` does not fail when `方法` already
exists — every `#读书` simply becomes `#方法`, and the two vocables become one
because the words that spelled them are now the same. There is nothing to
resolve and nothing to keep in step.

What was missing was not a mechanism, then, but a way to *ask for that*: a user
looking at a vocabulary with `读书` and `读书/技术` and `技术` in it wants to say
"these are one thing", not to retype a name and hope.

## Decision

**Merging is offered as its own action, and implemented as a rename whose target
is an existing tag.**

* The vocabulary lists the other tags to choose from, with their counts, so the
  target is picked rather than typed.
* The write is the same batch write as a rename: every file that carries the tag
  is rewritten, and the whole action is one undo step (`ADR-0016`).
* There is **no alias table**. A tag has no identity beyond its spelling, and an
  alias layer would be a second source of truth that search, filtering and the
  link graph would all have to resolve.
* The surviving tag is the one that was chosen as the target: its spelling,
  its case, its place in the namespace.

## Consequences

### Positive

* Cleaning a vocabulary is one action with one undo, exactly like renaming.
* The counts add up on their own: the vocabulary is derived from the files, so
  two tags becoming one is visible immediately rather than after a rebuild.
* Nothing new to keep in step: no alias list, no "redirect" tags that filter and
  search would have to follow.

### Negative

* A merge cannot afterwards be told apart from a rename: the history records the
  files, not the intention. Undo works; "un-merge" as a concept does not exist
  beyond it.
* Spelling variants merge into one spelling — `#Work` merged into `#work` is
  rewritten to `#work`, and the capitalisation is gone. That is what merging
  means, but it is a write to text the user typed in a particular way.
* Merging a namespace into one of its children (`读书` into `读书/技术`) is
  allowed and produces `读书/技术/技术` for the parent tag itself. It is a
  nonsensical request, and the app does not pretend to stop it.

## Alternatives considered

* **Keep an alias table so the old spelling keeps working.** Rejected: tags have
  no identity, so an alias would be a second definition of "the same tag" that
  search, filters and the graph would each have to consult (ADR-0002).
* **Leave merging as "just rename it and hope".** Rejected: it is the same write
  with a worse surface, and the vocabulary is exactly where the user notices the
  problem.
* **Refuse to merge when the target exists.** Rejected: that forbids the useful
  case in order to avoid a collision that does not actually lose anything.
