# ADR-0015: A Section Reference Is a Fragment, and the Graph Stays Document-Level

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-OE-009` (linking, backlinks), refines ADR-0002

## Context

`F-OE-009` asks for block references — `[[target]]`, `((block-id))` in Org's own
spelling — so a link can point at *part* of a document rather than all of it.
That is the difference between "see that note" and "see the thing you said in
it", and the second is what people usually mean.

Org answers this with explicit ids: a block carries `:ID:` or a heading carries
`:CUSTOM_ID:`, and `((id))` points at it. That works, and it costs the writer a
step: before a section can be linked to, somebody has to name it.

The workspace already has a reference syntax of its own —
`orgdown://note/<slug>` and `orgdown://journal/<id>` — parsed in one place,
recognised in both Org link and bare form, extracted into one link graph.

## Decision

**A section reference is the note reference with a fragment:**
`orgdown://note/reading#interval-repetition`.

* **Anchors are derived, not assigned.** A heading's anchor is its title slugged
  the way a note slug is built (`Interval repetition` → `interval-repetition`,
  Chinese kept as written), so every heading in every hand-written Org file is
  already addressable. A `CUSTOM_ID:` wins when it is there, because that is the
  user deciding what this section is called.
* **Repeats are numbered, not duplicated.** Two headings with the same title get
  `notes` and `notes-2`, in document order, so both can be linked to.
* **The graph stays document-level.** A reference with a fragment still produces
  one backlink to the *note*: `documentId` ignores the anchor. Sections are
  locations inside a document, not documents.
* **The label carries the section.** A reference row reads "Reading notes ›
  Detail", because a list of backlinks that all say the same note is a list
  nobody can choose from.
* **A missing section is not a broken link.** If the heading was renamed or
  deleted, the reference still lands on the note (the row falls back to the note
  title). The alternative — a dead link because someone edited a heading — would
  make anchors a liability.

## Consequences

### Positive

* Linking to a section needs no ceremony: type `[[`, Tab into a note, pick the
  heading. Nothing has to be named first, and a file written in Emacs gets the
  same treatment.
* The graph stays small and rebuildable (ADR-0002): a section reference is one
  edge, and the index still costs one pass over the files.
* The URI is still a URI. A fragment is what URLs have always used for "this
  part of the page", so the navigation side is `?section=` on the note route and
  nothing else has to learn a new shape.
* Anchors survive re-ordering, because they name a heading rather than a line.

### Negative

* Renaming a heading *does* move a derived anchor, so a reference to it becomes a
  reference to the note as a whole. A user who needs a stable address writes a
  `CUSTOM_ID:` — which is exactly Org's answer to the same problem.
* Two different sections can slugify to the same anchor (`Summary` and
  `summary`), and the later one is renamed by the app rather than by the user.
* Backlinks do not distinguish sections: the note page lists the same note once,
  however many of its sections were referenced. A per-section backlink view is a
  separate piece of work.
* Org's literal `((block-id))` syntax is still not recognised. This record
  chooses the URIn, which the workspace already parses, over a second spelling.

## Alternatives considered

* **Require `:CUSTOM_ID:` on every linkable heading.** Rejected: it makes
  linking a two-step chore and leaves every file written before this feature
  unlinkable until it is edited.
* **Give sections their own graph nodes.** Rejected for now: it multiplies the
  index by the number of headings, and it would make "what links to this note"
  and "what links to this section" two different questions with two different
  answers, when the first is what people ask.
* **Address a heading by line number or ordinal.** Rejected: line numbers move
  when anything above them changes, so the reference would point at the wrong
  section the first time somebody edited the file above it.
