# ADR-0049: A Document's Path Is Where Its File Is

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-index` (`query.ts`), `apps/web`
  (`entities/journal-entry/api/journal-repository.ts`, `widgets/app-sidebar`); `F-OE-014`
  US14.1/US14.9; `ADR-0002`, `ADR-0007`, `ADR-0012`

## Context

`F-OE-014` lists what its query language still cannot do. Two of those were small and
concrete: `title:` and `path:`, and a count beside each saved view in the rail — a list of
names with no numbers makes the reader open every one to find out whether it is worth
opening.

`title:` is easy to define. `path:` is not, because of what the workspace looks like:
a note is one file, but a journal entry is one of several entries **inside one bucket file**
(`ADR-0007`). A journal entry has no file of its own, so "the path of this entry" is a
question the data does not answer directly. Answering it with the entry's id would be
worse than not answering: an id is not a path, and `path:2026-09-14` would then mean
something about identifiers rather than about files.

## Decision

### 1. `path:` is where the document's file is

* a **note** answers with its own file: `notes/reading.org`;
* a **journal entry** answers with the bucket file that holds it:
  `journal/2026/2026-09-14.org`.

So `path:notes/` is "everything in my notes directory", and `path:2026-09` is "everything I
wrote that month, entry by entry". Several entries answering with the same path is not a
bug in the filter; it is the truth about how the journal is laid out, and it is exactly the
question someone asks when they remember *where* rather than *what*.

Like every other filter, the match is a case-insensitive substring. A document whose caller
never said where it lives matches nothing: a host that does not know the answer must not be
made to guess one from an id.

### 2. `title:` is a substring of the title

Titles are sentences; people remember part of one. Equality would make the filter useless
unless the user typed the whole title, and there is no way in this language to say "and this
time I meant capitals".

### 3. A title or a path explains itself

The explanation line a filter-only query produces is the title, or the path. Neither is a
line of the body — for a note the title is a property, for an entry the first line was used
as one — so quoting the text would be quoting something that is not there.

### 4. A view's count runs the same engine, uncapped

The number beside a view in the rail is produced by `countMatches`, which is the same
parsing and the same filters as opening the view, with nothing capped and nothing kept. A
count that stopped at the search limit would be a number nobody could trust, and a count
computed by a second implementation would sooner or later disagree with what opening the
view lists.

## Consequences

* Two entries of the missing list in `F-OE-014` are done: `title:`/`path:`, and view counts.
* The rail now costs one uncapped pass per saved view over a snapshot that is already in
  memory. Views are few and user-made; if someone keeps fifty, the right answer is to ask
  the snapshot once and count all of them together, which the current shape allows without
  changing the engine.
* `QueryDocument` gained an optional `path`. It is optional because the engine is also used
  by callers that have no filesystem in front of them — a test, a future export — and
  "unknown" has to be expressible.

## Alternatives considered

* **`path:` matches the document id.** Rejected: it would make `path:` a synonym for `id:`
  and quietly wrong about journal entries, whose ids say when they were captured rather than
  where they are stored.
* **Give an entry a synthetic path of its own** (`journal/2026/…org#entry-2`). Rejected: it
  is not a file, it would not open anywhere, and it would exist only to make a filter look
  tidier.
* **Exact matching for both filters.** Rejected for the reason in §2.
* **Count with the same limit as the search.** Rejected: the number would silently mean
  "at least twenty".

## Compliance

* `packages/orgdown-index/src/query.test.ts` — `title:` and `path:` match in pieces, ignore
  case, combine with `or` and `-`, explain themselves with the title or the path, and match
  nothing when the caller never said where a document lives.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — a note answers with
  its own file and an entry with its bucket; `countMatches` counts both kinds, uncapped, and
  agrees with what `queryWorkspace` lists.
* `apps/web/src/widgets/app-sidebar/AppSidebar.test.tsx` — a view row carries how much is
  behind it.
