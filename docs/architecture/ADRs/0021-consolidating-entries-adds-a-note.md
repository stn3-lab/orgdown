# ADR-0021: Consolidating Entries Adds a Note, and Keeps the Originals

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `F-IA-007` (multi-block context), `F-CI-001`, `F-IA-003`; `apps/web`

## Context

A journal fills up with fragments, and after a month the same subject is spread
over a dozen of them. `F-IA-007` asks for "multi-block context" — several blocks
handed to the agent at once — and the obvious use for it is exactly that:
collect the fragments into one document.

Three questions decide what that means:

1. **What happens to the fragments?** Are they moved, copied, or left alone?
2. **Who says where the note came from?** The agent, or the application?
3. **How does the user agree?** A new document has nothing to diff against.

The product already answers a smaller version of the first question:
promoting one entry to a note (`F-CI-001` AC4) writes a note that points back at
the entry and leaves the entry where it is.

## Decision

### 1. The unit is what the user picked

Picking is a mode of the journal: a control turns the stream into something to
choose from, and while it is on a card **chooses** rather than opens for editing,
because a card that could be both would make every click a question. The chosen
entries are sent together, oldest first, capped at a number the panel states.

### 2. The note cites what was sent, and the application writes the citation

The note ends with a `来源：` section listing the entries as ordinary
`orgdown://` references, and that section is built **from the entries that were
actually sent**, never from the agent's answer. An id the model invented would
be a dangling link in the graph, and a citation the reader cannot follow is
worse than no citation at all (`F-OE-009`).

The same renderer serves the answer flow, so one idea has one format.

### 3. Nothing is deleted

Consolidating adds a note. The entries stay where the user wrote them, and the
note points at them; deleting them remains a separate, explicit act — a second
brain that removes the raw material when it files it is one nobody dares file
into.

### 4. The document is read before it is kept

Two steps in one dialog: ask, then read the proposed note and keep it or not.
There is no line-by-line comparison, because there is nothing to compare a new
document against — what the review is for here is judgement about the document
as a whole, and the agent's own explanation is shown beside it.

## Consequences

### Positive

* A pile of fragments becomes a document without the user losing the fragments,
  so the operation is safe to try.
* The note is in the graph from the moment it is written: the entries' backlink
  lists gain it, and its own reference list gains them.
* One selection flow serves the journal and the search results, because both
  render the same cards.

### Negative

* The workspace grows: a consolidation produces a note *and* keeps everything it
  was made from. Tidying up the fragments afterwards is the user's call, and
  nothing here helps with it.
* A selection lives in the page rather than in the address, so it is lost on a
  reload. Saving a query as a view (`F-OE-014`) is the durable version of the
  same intent.
* Sending many entries sends much of a journal to the agent. The cap bounds it,
  and the entries are the user's own words on their own machine, but the panel
  says how many went, because a prompt is not a place to be surprised by size.

## Alternatives considered

* **Let the agent edit the entries in place** (rewrite each, or delete the ones
  it merged). Irreversible from the user's point of view, and it would make the
  agent the author of their journal rather than a reader of it.
* **Move the entries into the note** (cut and paste). The journal is the record
  of what happened when; emptying it to fill a note rewrites history.
* **Have the agent write the source list.** It cannot know the entry ids, and a
  model that guesses them puts broken links in the file.
* **Diff the proposal against nothing, line by line.** A diff needs two
  versions. Showing the whole proposed note is the honest version of "review
  this", and the parts not wanted are edited after it exists.
* **A selection that spans notes and entries.** The unit of consolidation is
  currently one kind of thing at a time; mixing them means deciding what the
  note's sources look like when they are not all entries, which can wait.

## Compliance

* The entries are sent; nothing about them is changed by being sent.
* The note cites exactly what was sent, and the citation is written by the
  application.
* No entry is moved, rewritten or deleted by consolidating.
* The user reads the document before it becomes a file.
* Intelligence runs through the user's own local agent (`ADR-0008`); no content
  leaves the machine.
