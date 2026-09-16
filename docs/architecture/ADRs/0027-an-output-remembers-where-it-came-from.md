# ADR-0027: An Output Remembers Where It Came From

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`notes/`, `org/properties.ts`), `apps/web` (`pages/NotePage`, `features/notes-grid`, `features/ai-assist`), `docs/product/zh-cn/product-model.md`; `F-OE-005`, `F-IA-007`, `F-OI-001`

## Context

A note in OrgDown is a file with a title and a body (`notes/<slug>.org`), and
the product's own framing of it has been thin: it is "a document", with no way
to say what it is *for*. The product model calls it what it is — an **output**,
a thing shaped for a reader (which may be the user, later) — and that framing
implies three facts the format cannot express today:

1. **where it came from** — which timeline entries or other outputs support it;
2. **how far along it is** — a draft and something finished are not the same
   thing, and today's interface cannot tell them apart;
3. **who it is for**.

One of the three already has a home: since `ADR-0021`, consolidating entries
writes a `来源：` section of `orgdown://` references, and the application — never
the model — writes it. The other two have nowhere to live.

The temptation is to keep them somewhere else: a JSON file beside the workspace,
a folder per state, a small database. All three make a claim about a document
that is not in the document, which is what `ADR-0002` forbids.

There is direct evidence for the fourth fact, the one about sources: when a
model assembles the citations itself, they point at the wrong places — Notion's
Q&A has a documented pattern of linking to the wrong section because the index
is flat and anchors are lost (R16). Sources written by the application cannot
drift that way; see `docs/research/references.md`.

## Decision

1. **An output is a note.** Same directory, same file format, same read-and-
   replace discipline (`F-OE-005`). No new entity type, no new store.
2. **State and audience live in the file's preamble as Org keywords**:

   ```org
   #+TITLE: 上周的复盘
   #+STATUS: draft
   #+AUDIENCE: 团队
   ```

   `#+STATUS:` is one of `draft`, `shaping`, `published`; `#+AUDIENCE:` is one
   free line, absent by default. Both are read by the existing
   `readDocumentProperties`, so they are already queryable
   (`prop:STATUS=draft`) and visible to anyone who opens the file in Emacs.
3. **Absent means unstated, not "draft".** A note written before this decision
   has no status, and the interface says nothing about it. A note the
   application *creates* starts as `#+STATUS: draft`.
4. **Status is not a workflow engine.** Three words, no required transitions, no
   gates, no reminders. It answers "how far along is this?" and nothing else.
5. **Sources are written by the application, as a body section.** The existing
   `来源：` section (`ADR-0021`) is extended to any assembled output, and the
   note page shows those references as a panel that walks back to the entries
   they name. The model may *suggest* a source; what lands in the file is what
   the application actually read and sent.
6. **An AI-drafted output records its sources by construction** — the list of
   what was sent *is* the list of sources — so provenance cannot be invented and
   cannot be forgotten.

## Consequences

* The note page header gains a status chip and, when there is one, an audience;
  the body gains a sources panel when the note has a `来源：` section.
* Saved views can answer "what is still a draft" with the query language that
  already exists (`F-OE-014`), and the notes list can filter by status without
  reading anything twice.
* Export can include or omit the preamble keywords the way it treats other `#+`
  lines (`F-OI-001`), so printing a draft does not silently look published.
* A user who never sets a status is never nagged about it; a user who does gets
  one more true thing to filter by.
* `来源：` becomes a contract with tests on both sides: written when the
  application assembles a document, and shown as links when read.

## Alternatives considered

* **A property drawer (`:STATUS: draft`).** Equally queryable, and rejected for
  discoverability: the preamble is where a reader looks for what a document is,
  and a drawer is where a machine puts what a reader does not need.
* **A folder per state** (`notes/drafts/…`). Rejected: state is not identity, so
  moving files on a status change would break references — `F-OE-005` renames
  files only when the *title* changes — and it turns a three-word choice into a
  file move.
* **State beside the workspace** (a JSON index). Rejected: it is a second source
  of truth for a fact about a document, and it would be wrong for every note
  written in Emacs.
* **Deriving state from activity** ("edited recently ⇒ shaping"). Clever and
  unexplainable; a user cannot argue with a number they cannot see.
* **No state at all, only sources.** Rejected: "what is unfinished" is the first
  question a workspace of outputs raises, and the AI work (`F-IA-005`,
  `F-IA-007`) is built around documents that are still in progress.

## Compliance

* `docs/product/zh-cn/product-model.md` — the model this record serves.
* `packages/orgdown-core/src/notes/file.ts` — `readNoteStatus`,
  `readNoteAudience`, `setNoteStatus`, `setNoteAudience`, and the header scan
  (`PREAMBLE_KEYWORD_LINE`) that keeps a preamble keyword out of the body.
* `packages/orgdown-core/src/org/properties.ts` — the keyword reader the status
  is read through.
* `apps/web/src/pages/NotePage.tsx` — the status and audience chips and the
  sources panel.
* `apps/web/src/shared/lib/org/note-sources.ts` — `sourcesSection` (write) and
  `sourcesInBody` (read), so the section has one definition on both sides.
* `apps/web/src/entities/note/api/note-repository.ts` — `setStatus`,
  `setAudience`, and the draft a created note opens with.
* `apps/web/src/features/ai-assist/model/consolidate-note.ts` — the writer that
  already records sources, extended to drafts.
