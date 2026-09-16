# ADR-0153: A Name Finds the Note That Answers to It, and a Missing One Can Be Written

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B7`, the second half; `F-OE-009` AC-OE-009.1)
* **Scope**: `packages/orgdown-core` (`org/links.ts`), `apps/web`
  (`shared/lib/org/note-names.ts`, `shared/lib/org/NoteNameProvider.tsx`,
  `app/providers/note-name-resolver.tsx`, `shared/components/OrgText.tsx`,
  `shared/lib/org/use-open-link.ts`, `features/org-editor/**`,
  `entities/journal-entry/api/journal-repository.ts`, `pages/NotePage.tsx`),
  `apps/api` (`workspace/read-workspace.ts`); `F-OE-009`, `F-OE-001`; `ADR-0151`
  (a link can name a note), `ADR-0018` (a `#+NAME:` block owns its name),
  `ADR-0061` (a dangling reference is said out loud), `ADR-0002` (one copy of a
  rule), `ADR-0049` (a note's address is its file)

## Context

`ADR-0151` made a bare `[[name]]` mean a note, and the rule it wrote was
deliberately thin: the name becomes a slug (`noteSlug`), the slug is the address,
and that is the whole of it. That covers what this application writes — it creates
`notes/<slug>.org` from a title, and renaming a note moves the file, so title and
address stay in step — and it does not cover the vaults the record was written
for.

A folder somebody has kept in Emacs (or imported from anywhere else) has notes
whose file names are not their titles. `notes-about-reading.org` with
`#+TITLE: Reading notes` is the normal shape of such a file, and `ADR-0015`'s own
reasoning applies: a person links to a document by what it is *called*. The
sentence in `ADR-0151`'s "Named, not hidden" section named this exactly —
`[[title]]` where the title is not the file name does not resolve — and the
feature document has asked for the opposite since it was written:
`F-OE-009` AC-OE-009.1 says a link written as `[[现有文档标题]]` should point at
the document called that, and that a link to a document nobody has written should
offer to create it.

Two facts make this a small change rather than a new feature. The graph is built
from one snapshot that already holds every note's slug and title
(`IndexedDocument`), and the reading surfaces already ask a callback which note a
name points at (`ADR-0151`'s `resolveName`). What was missing was the *answer*:
nobody had said what a workspace's names are, so every surface guessed the slug.

## Decision

### 1. A name is resolved in the workspace, in one order

`resolveNoteSlug(notes, name)` in core, and it is total — it always returns an
address:

1. **the file this application would give the name** — `noteSlug(name)`, so
   `[[Reading notes]]` and `notes/reading-notes.org` are one thing;
2. **a note that says it is called that** — its `#+TITLE:`, compared trimmed and
   case-insensitively — and only when **exactly one** note claims it;
3. otherwise the name's own slug, which is where a note would go if it were
   written now.

The order is the decision: a slug is an address and a title is a claim, and where
both exist the address wins, because that is the note the application itself would
have linked to. A title several notes claim resolves to nobody — picking one is a
decision the link did not make, and the link keeps the address it had before there
was any note at all (`ADR-0061`).

### 2. One lookup, above the routes, for every surface that draws a link

The answer is a workspace fact, and the surfaces that render links are shared
components that hold no workspace. So the answer arrives through a provider
(`NoteNameProvider` in `shared/`, filled by `NoteNameResolver` in `app/`), and a
surface asks it two questions: *which address does this name have* (`slugOf`) and
*does anything answer to it* (`has`).

The provider is filled from `journalRepository.noteIdentities()` — the link
graph's own snapshot, which every page already builds — so a title here is the
same title the graph compares against, and the lookup is a question rather than a
second read of `notes/`. Without a provider in scope (tests, Storybook, the
editor's highlighting before React is in the tree) the fallback is the name's own
slug: the previous behaviour, not a second one.

Every place that turns a written name into an address goes through it: the
reading surface (`OrgText`), which draws the label and hands the *written name*
along with the click; `useOpenLink`, which is the one function that turns a link
into a route; the editor's live preview, which draws the same label and carries
the reference for the hover preview (`ADR-0056`); the editor's Cmd/Ctrl-click;
the repository's link graph (`targetsOf`, `contextOf`, and through them
backlinks, `link:` queries, related entries and the neighbourhood walk); and the
API's own index, which resolves from the same list of documents.

### 3. A name nobody has written is a link to a page that offers to write it

`F-OE-009` AC-OE-009.1's second half. When the name resolves to an address no note
answers to, the link still goes there, and the address carries the word the user
wrote (`/notes/<slug>?name=<written>`). The note page shows what it read —
`还没有这篇笔记：Reading notes` — says which file it would write
(`notes/reading-notes.org`), and offers one button: **新建这篇笔记**.

The title of the note it writes is **the words the link was written with**, which
is why the name travels in the address at all; when somebody types the address by
hand there are no words to borrow, so the note is called what the address says
(`weekly-review` → `weekly review`) and renaming it is the user's own act. The
body starts empty: a note created from a link is a name looking for a paragraph,
and writing one is exactly the thing the feature exists to make possible.

The link that was dangling **becomes valid without being rewritten**: the file now
has that slug, so the next resolution finds it (`ADR-0151`'s rule — a name link
points at a note of that name — did not have to change).

### 4. The graph and the page ask the same question

Backlinks, `link:` queries, the related material a question is answered from, and
the API's index all resolve names through the same function, so "what points here"
cannot depend on whether the answer came from a page, a query or the service. The
one thing that does *not* resolve is the exporter, which keeps the rule `ADR-0151`
§5 gave it: an exported page is a URL space, and its bare targets stay relative
URLs.

## Consequences

* **Measured in the packaged application** (real `OrgDown.app`, a folder holding
  `notes/notes-about-reading.org` with `#+TITLE: Reading notes` and an entry
  writing `见 [[Reading notes]] 里的说法，以及 [[还没有写的一篇]] 的说法。`):
  * the entry's first link is drawn as
    `data-org-link="orgdown://note/notes-about-reading"` — the file that answers to
    the title, not the address the name would have had;
  * clicking it opens `/notes/notes-about-reading`, whose heading reads
    `Reading notes`;
  * the second link is drawn as `orgdown://note/还没有写的一篇` and clicking it lands
    on `/notes/还没有写的一篇?name=还没有写的一篇`, where the page says
    `还没有这篇笔记：还没有写的一篇`, names the file it would write, and offers
    `新建这篇笔记`;
  * pressing it writes `notes/还没有写的一篇.org` with
    `#+TITLE: 还没有写的一篇`, opens the note, and the entry now appears in that
    note's 被引用 list — the link that was dangling became valid without a single
    byte of the source being rewritten.
  * in the **editor**, typing `见 [[Reading notes]] 的说法` inside
    `notes-about-reading.org` and moving the caret off the link leaves a drawn
    label carrying `data-org-link="orgdown://note/notes-about-reading"`: the
    writing surface asks the same question the reading surface does, and answers
    it with the same lookup.
* **Two rules that seemed to conflict are now one**: `ADR-0018`'s `#+NAME:` block
  still wins the name inside the document it was written in (`ADR-0151`), and
  outside it a name finds the note that answers to it. A document can therefore
  say "this name is my block" while the rest of the workspace says "this name is
  that note", and each sentence is about the place it was written.
* **Named, not hidden**:
  * **Aliases** (`AC-OE-009.5`) do not exist: a note has one title, and the
    fallback is that title, not a list of nicknames. Nothing in the model holds a
    second name, and inventing one is a change to the file format, not a lookup.
  * **A title several notes claim resolves to nobody.** The link goes to the
    address its own name would have, and the page it lands on offers to create a
    note there — which is honest but is not "pick the right one of two".
  * **The `#+TITLE:` is not searched inside the body, and not fuzzy-matched**: a
    typo is a name nobody has written, which is a page that offers to write it.
  * **Case and surrounding whitespace are ignored; nothing else is** — no
    punctuation folding, no accent folding, no substring matching.
  * The **editor's live preview** resolves through the same lookup, but it is the
    lookup *in force when a label is drawn*: the notes arrive after the view is
    built, and a resolution captured at that moment would leave every title-only
    link stale for as long as the editor stayed open. The value is therefore read
    through the caller's ref each time a label is drawn.
  * **Creating a note from a link writes nothing else**: no body, no tags, no
    backlink, no entry. The workspace gains one file with a title.

## Alternatives considered

* **Resolve by title always, ignoring the slug order.** Rejected: a note whose
  title happens to be another note's address would silently steal its links, and
  the address is what this application writes when it links on purpose.
* **Resolve to the first matching title when several match.** Rejected: it makes
  the meaning of a link depend on the order of `notes/` — a fact nobody wrote down
  and nothing keeps stable.
* **Keep a name index in the workspace** (a `.orgdown/names.json`). Rejected: it
  is a second place a title lives, and it would need invalidating on every edit to
  a note's first line (`ADR-0002`: the text is the truth, and an index is
  rebuilt).
* **Rewrite the link when a note is created** (`[[x]]` → `[[orgdown://note/x][x]]`).
  Rejected: the PRD's sentence is that the link *becomes* valid, and it does —
  rewriting the user's text to say what the resolution already knows would be the
  application editing a sentence to its own taste (`ADR-0002`).
* **Offer creation from the hover preview instead of the note page.** Rejected for
  this record: the preview is a reading convenience with no controls of its own
  (`ADR-0056`), and a write hidden behind a hover is a write nobody asked for. The
  page a link lands on is where the user already is, looking at the answer.

## Compliance

* `packages/orgdown-core/src/org/links.test.ts` — `resolveNoteSlug` (the address
  first, the title second, whitespace and case, two notes claiming one title,
  nobody claiming it, and the file's own spelling), and `referencesInText` finding
  a note by title.
* `apps/web/src/shared/components/OrgText.test.tsx` — a name link carries the
  reference the workspace resolved, and hands the written name to the click.
* `apps/web/src/shared/lib/org/use-open-link.test.tsx` — a name routes to the note
  that answers to it, and carries the written name when nothing does.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — the drawn label
  carries the resolved reference.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — a note
  whose file is named something else is the backlink target of a link written as
  its title, and the address it does not have finds nothing.
* `apps/api/src/workspace/read-workspace.test.ts` — the API's index resolves the
  same link through `link:<slug>`.
* `apps/web/src/pages/NotesPage.test.tsx` — a missing note says what it read and
  writes `notes/reading-notes.org` with `#+TITLE: Reading notes`; a hand-typed
  address names the note after its words.
* Measured in the packaged application: the observations in Consequences,
  screenshotted (`/tmp/title-link-resolved.png`, `/tmp/title-link-missing.png`,
  `/tmp/title-link-editor.png`).
* `pnpm verify` — the whole gate.
