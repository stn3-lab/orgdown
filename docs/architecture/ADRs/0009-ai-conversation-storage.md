# ADR-0009: AI Conversation History Lives Beside the Workspace, Not In It

* **Status**: Accepted
* **Date**: 2026-09-13
* **Deciders**: OrgDown maintainers
* **Scope**: `F-IA-007`, `F-IA-009`, `features/ai-assist`, `features/universal-chat`
* **Related**: ADR-0002 (plain text is the source of truth), ADR-0007 (journal file layout), ADR-0008 (intelligence runs through the user's local agents)

## Context

`F-IA-007` asks for a conversation about a block: the user asks for a rewrite or
an opinion, iterates, and applies a version they like. Its acceptance criteria
include that the conversation is saved, so an earlier suggestion can be found
again (AC-US1-08).

Saving it raises a question this project has answered three times already, each
time in the same direction: what is content, what is configuration, and what is
a derived aid?

* **Content** is what the user wrote. It is plain Org text, and it is the only
  thing that must round-trip byte for byte (ADR-0002).
* **Configuration** belongs to the workspace but not to its text, so it lives in
  `.orgdown/config.json`.
* **Derived aids** — indexes, backlink counts, the waterfall view — are rebuilt
  from content and may be deleted at any time (ADR-0002, ADR-0007).

A transcript is none of these exactly. It is not content: writing machine
dialogue into the user's journal would change their file, break the
byte-preservation promise, and clutter a document they may open in Emacs. It is
not configuration either, because it grows and it belongs to one block. And it
is not derivable — nothing can rebuild a conversation that was not recorded.

## Decision

**A conversation is an auxiliary document under `.orgdown/ai/`, one file per
entry, and it never touches the user's text.**

### 1. One JSON file per entry, named by its identifier

<!-- `F-IA-009` adds a second shape: the docked chat keeps its conversation in
`.orgdown/ai/chat.json` — the same directory, the same rule, one file because
there is one conversation. Named conversations (several files under a
directory) are a later step, and this record already says where they go. -->

`.orgdown/ai/<entry-id>.json` holds the turns in order:

```json
{
  "version": 1,
  "entryId": "6f1c…",
  "turns": [
    { "role": "user", "text": "写得更生动一点" },
    { "role": "agent", "text": "……" }
  ]
}
```

The identifier is sanitised before it becomes a file name, so an imported entry
with an unusual id cannot write outside the directory.

### 2. Losing it loses nothing that matters

The file is an aid, not knowledge: the text the user wrote stays in the journal,
and the entry remains complete without the conversation. Deleting `.orgdown/ai`
must leave a working workspace, which is the test any future addition to this
directory has to pass.

### 3. It travels with the workspace, and it dies with its entry

The transcript is read and written through the same storage port as everything
else, so it follows a connected folder to another machine instead of living in
one browser. Deleting an entry deletes its conversation, because a transcript
whose subject is gone is litter rather than history.

### 4. Nothing reads it back into content

Applying a suggestion replaces the entry's text with text the user chose, and
that write goes through the undoable path like a typed edit (`F-OE-016`). The
transcript records what happened; it never becomes the entry.

## Consequences

**As of `ADR-0074`** this directory holds a second kind of file,
`.orgdown/ai/feedback.json` — the suggestions the user has said "not relevant"
to. It passes the same test the decision above sets: delete the directory and the
workspace still works, with the suggestions coming back.

### Positive

* The journal, the notes and every `.org` file stay exactly what the user wrote,
  which is what makes them openable in Emacs, diffable and archivable.
* Conversation history survives a reload, a restart and a device change, without
  a server or an account.
* The storage rule is uniform: content in `.org` files, configuration in
  `.orgdown/config.json`, aids in `.orgdown/`.

### Negative

* `.orgdown/` grows with use. It is text, it is inspectable, and it is safe to
  delete, but it is not free.
* An entry id is the only link between a transcript and its subject, so a
  conversation cannot be carried across a rename that changes the id.
* A user copying one journal file to another machine leaves the conversation
  behind. This is the correct trade — the text is what travels.

## Alternatives considered

* **Write the conversation into the entry as a `:LOGBOOK:` drawer or a block.**
  Rejected: it mutates user content, breaks byte preservation for a derived
  artefact, and would appear in every export.
* **Keep it in browser storage only.** Rejected: it breaks the sovereignty
  promise, since the conversation would vanish with the browser profile while
  the entries survived in the folder.
* **One database for all conversations.** Rejected for now: a single file is
  more inspectable, and per-entry files mean a delete is a file delete. A store
  can replace this without changing the UI if transcripts ever get large.

## Compliance

* No conversation content may be written into a `.org` file.
* Deleting `.orgdown/ai` must not break any feature; nothing may depend on a
  transcript existing.
* A transcript must never contain a credential, and no credential exists for
  intelligence to begin with (ADR-0008).
