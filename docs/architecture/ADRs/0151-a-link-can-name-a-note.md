# ADR-0151: A Link Can Name a Note

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B7`, the first half)
* **Scope**: `packages/orgdown-core` (`org/links.ts`), `apps/web`
  (`shared/lib/org/classify-link.ts`, `shared/lib/org/use-open-link.ts`,
  `shared/components/OrgText.tsx`, `features/org-editor/model/live-preview.ts`,
  `features/org-editor/model/editor-extensions.ts`,
  `entities/journal-entry/api/journal-repository.ts`), `apps/api`
  (`workspace/read-workspace.ts`); `F-OE-009`, `F-OE-001`; `ADR-0002` (the text is
  the truth), `ADR-0018` (a `#+NAME:` block owns its name), `ADR-0015` (a
  reference may name a place inside a document), `ADR-0056` (a link can be looked
  at before it is followed), `ADR-0061` (a dangling reference is said out loud),
  `ADR-0144` (one rule, in one place)

## Context

This application writes a link to one of its own documents as a **reference**:
`[[orgdown://note/间隔重复][间隔重复]]`. That is deliberate — a name is not an
address, and `ADR-0015`/`ADR-0018` build the addressing scheme on the reference,
not on the name — and it works, as long as the links were written here.

A vault somebody wrote in Emacs does not look like that. It is full of the other
form, Org's own:

```org
见 [[间隔重复]]，再看 [[Reading notes][那篇英文的]]。
```

Both of those are links a person made on purpose. This application read neither.
`classifyLink` refused a bare target (it was not one of ours, not `file:`, not a
scheme), so the reading surface drew the label as plain text with nothing to
click; `extractReferences` and `referenceOccurrences` only match
`orgdown://…`, so the graph recorded **no link at all** — the note had no
backlinks from the entry that names it, `被引用 N` did not count it, and `link:` in
the query language could not find it. And `findPhraseOccurrences` skips a phrase
inside `[[…]]` as "already a link", so the mention machinery would not offer to
link it either: the one thing the user had already done was the one thing that
left no trace. Half of an Emacs user's links were invisible in the exact
application that claims to read their files.

Two facts made the answer small rather than a new feature. First, Org's own
meaning for these links is one this application already implements: `[[name]]` in
Org points at a `#+NAME:` block of the document it was written in, and that is
`ADR-0018`, already in the reading surface, the exporter and the editor. Second,
people also write `[[name]]` meaning "the note I called that", and we already know
how to turn a name into an address: `noteSlug` + `noteReference`, which is what
the `[[` completion inserts.

## Decision

### 1. Which targets are names, in one place

`packages/orgdown-core/src/org/links.ts` gains `noteNameOfTarget(target)`: the
name a target spells, or `null` when it is somebody else's syntax. A name has no
scheme (`https:`, `file:`, `mailto:`, our own `orgdown:` — one colon after
letters is a scheme, so `笔记: 草稿` is still a name), is not one of Org's internal
forms (`*Heading` is a headline search, `#custom-id` an id), and is not a path
(anything with a `/`). Everything else stays text, exactly as it was.

### 2. The graph reads both forms

`referencesInText(text)` answers with `referenceOccurrences` **plus** every link
whose target is a name, turned into the reference for a note of that name
(`orgdown://note/<slug>`, so `[[Reading notes]]` and `[[reading-notes]]` are the
same note), sorted by position. `extractReferencesInText` is the string half for
the callers that only want targets. Both scans cannot overlap: a scheme is not a
name, so one link is never read twice.

**A name the document itself claims is not a note** (`ADR-0018`). If the text has
`#+NAME: 间隔重复`, then `[[间隔重复]]` in that same document points at that block —
the precedence the reading surface and the exporter already had, now in the graph
as well, through one shared rule: `namedBlockNames(text)` (trimmed, lower-cased)
is what every surface asks "who owns this name". The reading surface, the editor's
live preview, the link graph and both exporters were each building that set by
hand; they now build it the same way, which is the only reason they can be
expected to agree.

The API's own index (`apps/api`, `searchWorkspace`) is a second door into the same
question — `link:间隔重复`, `has:backlinks`, and what the published feed reports —
and it reads the same function, so an answer does not depend on which door it
came through.

### 3. The reading surface draws it as a link

Where a bare name is not the document's own block, `OrgText` renders the label as
a button carrying `data-org-link="orgdown://note/<slug>"` — the same attribute an
`orgdown://` link carries, which is what makes the hover preview (`ADR-0056`), the
backlink panel and the graph treat the two spellings as one thing.

A name **nobody has written yet** is a link like any other dangling reference: it
is clickable, and the note page says the note is not there (`ADR-0061`). Refusing
to draw it would be the application deciding the user's link was a typo.

### 4. The editor follows the same rule

Live preview draws the label of `[[间隔重复]]` with the reference on it, so
Cmd/Ctrl-hovering it shows the note's preview, and a Cmd/Ctrl-click hands the
caller the same reference the reading surface would follow — one spelling of
"that note", wherever the link was written. Both questions need the document, not
the line, so the editor reads the document's names once per pass and only when a
line on screen actually holds a link.

A name the document's own `#+NAME:` block claimed is **nothing to open** in the
editor: the block is already on screen, and a modifier-click there stays a click.
The reading surface scrolls to the block instead (it has a `((name))` jump already);
the editor has never navigated within a document, and this record does not add it.

### 5. The exporter keeps its own rule

An exported page is a URL space, not a workspace: `html.ts` writes a bare target
that is not this document's block as the relative URL it has always been, because
a package may well hold `[[notes/other.org]]` next to it, and rewriting every bare
target into an `orgdown://` reference would make the exporter the one place that
decides a target is a *note*. A `#+NAME:` block still wins there, as before.

## Consequences

* **Measured on the running application** (`demo` dataset, real browser):
  * an entry captured as `见 [[间隔重复]] 里的说法` draws one link —
    `data-org-link="orgdown://note/间隔重复"`, label `间隔重复` — and clicking it lands
    on `/notes/间隔重复`;
  * the note's 被引用 panel lists that entry (`2026年9月16日 周三 · 见 [[间隔重复]] 里的说法`),
    which is the half that had no trace at all before: no backlink, no count, no
    query hit;
  * an entry that starts with `#+NAME: 间隔重复` and then writes `[[间隔重复]] 的表格`
    draws **no** link to the note (`data-org-link` count 0) and adds **no** backlink
    (the note's panel keeps its 7 rows) — the block owns the name;
  * in the editor, typing `见 [[间隔重复]] 在编辑器里` and moving the caret off the link
    leaves a drawn label carrying `data-org-link="orgdown://note/间隔重复"`.
* **The graph now matches the file.** A vault written in Emacs reads here the way
  it reads there: names become references, both directions are listed, and the
  query language can ask about them.
* **Named, not hidden**:
  * `[[title]]` where the title is **not** the file name. A name becomes a slug
    (`noteSlug`), so `[[Reading notes]]` finds `notes/reading-notes.org`; a note
    whose *title* differs from its slug (`#+TITLE:` and the file disagree) is not
    found by its title this way. Org has the same gap — a name is not a title —
    and closing it would mean searching titles for every link, which is a lookup
    (`B5`/`B7`), not a rule.
  * `((块ID))` parsed across documents, bulk conversion of one form into the
    other, per-section or per-block backlink lists, and a graph view: unchanged,
    still in `B7`.
  * A bare target **with a file extension** (`[[手稿.org]]`) is read as a name,
    and therefore as a note slug, not as a file. A file is written `[[file:…]]`,
    which is what Emacs and this application both write.
  * A name nobody has written is a link to a note that is not there, and the note
    page says exactly that. **Offering to create it** from there — the second half
    of `AC-OE-009.1`, a "待创建" link that asks and then writes the file — is not
    implemented: this record makes the link point somewhere, it does not add an
    action to the page it lands on.
  * The editor does not jump to a named block of the document being edited; the
    reading surface is where that jump exists.

## Alternatives considered

* **Keep ignoring bare targets** (only read our own references). Rejected: it
  leaves an Emacs vault's links unreadable and invisible, and the register's
  done-condition is exactly that a link means the same thing here as there.
* **Treat every bare target as text and do the work in the reading surface only**
  (draw a link without telling the graph). Rejected: the graph is what makes a
  link *count* — backlinks, `被引用 N`, `link:` — and a link that can be clicked but
  leaves no trace is the defect this record is about, one layer up.
* **Let the name win over the document's own `#+NAME:` block.** Rejected: that
  reverses `ADR-0018`, which is Org's behaviour and the rule the reading surface
  and the exporter already had; block names are written *in* the document and a
  note's name is written *about* it.
* **Resolve by title** (search every note's `#+TITLE:` for the name). Rejected for
  this slice: it makes a link's meaning depend on a lookup that can change under
  it, and it is the same question `B7`'s `[[title]]` line asks. A slug is what the
  application already inserts when it writes a link.
* **Rewrite the exporter's bare targets into note links.** Rejected: see §5 — the
  export is a URL space, and the relative-target rule predates this record.

## Compliance

* `packages/orgdown-core/src/org/links.test.ts` — `noteNameOfTarget` (names vs
  schemes, `*heading`, `#id`, paths), `referencesInText` (both forms in position
  order; one link read once; a name a block claimed is nobody's target),
  `extractReferencesInText` (targets, de-duplicated; the same question as the
  occurrence scan) and `namedBlockNames`.
* `apps/web/src/shared/lib/org/classify-link.test.ts` — a bare target is a name; a
  scheme, a path, `*heading` and `#id` are not.
* `apps/web/src/shared/components/OrgText.test.tsx` — the drawn name link is a
  button with the note's reference; a `#+NAME:` block of the same name wins and is
  **not** a note link; an unwritten name still draws a link (dangling, `ADR-0061`).
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — a drawn label
  carries the note's reference, and `null` when the document's block owns the name.
* `apps/web/src/features/org-editor/model/editor-extensions.test.ts` — a
  modifier-click hands the caller `{ kind: 'internal', reference: 'orgdown://note/间隔重复' }`,
  and leaves a name the document's own block took alone.
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — an entry
  writing `[[间隔重复]]` is a backlink of the note `间隔重复`, and is **not** one when
  the entry's own `#+NAME:` block owns the name.
* `apps/api/src/workspace/read-workspace.test.ts` — the API index finds the same
  link through `link:间隔重复`, and not when a block owns the name.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/name-link-note.png`, `/tmp/name-link-block.png`,
  `/tmp/name-link-editor.png`).
* `pnpm verify` — the whole gate.
