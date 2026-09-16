# ADR-0168: A Note Can Embed Another Note's Block

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B9`; `F-OE-006` US5)
* **Scope**: `packages/orgdown-core` (`org/include.ts`), `apps/web`
  (`features/org-editor/model/{live-preview,editor-extensions,widget-host}.ts`,
  `features/org-editor/ui/{include-widget,OrgEditor}.tsx`,
  `shared/components/IncludedText.tsx`, `pages/NotePage.tsx`);
  `F-OE-006` US5; `ADR-0002` (the text is the truth), `ADR-0044` (live preview is
  the same statement as the reading surface), `ADR-0009`/`ADR-0018` (`#+NAME:`
  references inside one document), `ADR-0038` (an agent points, the program
  fetches — the same split, without an agent)

## Context

`F-OE-006` US5 asks for one note's block to be embedded in another, staying in
step with its source. Org has answered this since before this project existed:
`#+INCLUDE:` names a file, optionally a part of it, and the reader sees that
text. The feature document had it on its "not yet" list, and the reason is not
that the syntax is hard — it is that the *tempting* implementation is wrong.

Copying the passage into the note at the moment somebody writes the directive is
one line of code and produces a document that lies: the copy is stale the moment
the source changes, and nothing says so. `ADR-0002` is the rule that forbids it
in this product — the text is the truth, and this feature's whole point is one
text read twice.

## Decision

### 1. Org's own syntax, and the subset that means something here

```org
#+INCLUDE: "notes/间隔重复.org"
#+INCLUDE: "notes/间隔重复.org::* 为什么有效"
#+INCLUDE: "notes/间隔重复.org" :lines "12-20"
#+INCLUDE: "notes/间隔重复.org::* 为什么有效" :only-contents t
```

A **quoted workspace-relative path** (a bare name is accepted too, because Org's
manual writes quotes and being kind about that costs nothing), a `::* Title`
pointer for one section, `:lines "a-b"` for a range, `:only-contents t` to leave
the headline out. `:lines` wins when both are written: they are two ways of
saying "this part", and a line range is the more literal one.

**A note contributes its body**, not its header: `#+TITLE:`/`#+STATUS:` belong
to the file, and splicing them into the middle of another document would put
keywords where a reader expects prose. Anything that is not a `.org` file is
included as it stands.

### 2. Resolution is pure, and it has four guards

`resolveIncludes` takes the document and a **reader** (asynchronous, because
every real reader is: a browser reads a folder through a promise), and answers
with the parts and with the whole text expanded. It is in `orgdown-core`, which
has no IO, so every rule is testable without a disk — and `resolveInclude`
resolves **one** directive, which is what the interface needs when it has a line
and not a file.

The guards are all about somebody else's file:

* **inside the workspace** — an absolute path, a `..` segment or a backslash is
  refused, the same rule the share route and the plugin paths follow;
* **no cycles** — refused at the point the same file would be opened twice;
* **a depth limit** (four) — nesting is a convenience, not a language;
* **a missing or unreadable file is said**, in place, and the directive stays in
  the text: an include that silently expanded to nothing would be a document
  lying about what it is made of.

### 3. The editor keeps the directive and draws the passage under it

Live preview **does not replace** the line (`ADR-0044`'s rule is that the
written and the read statement are the same one, and here both are true at once):
the directive is the user's text and where a passage came from is the first thing
a reader wants to know. Below it, `IncludedText` draws the passage in a frame of
its own, with the source named and linked.

* **read-only by construction** — a checkbox inside an include belongs to the
  *other* file, and a surface that let it be ticked here would edit a document
  the reader is not looking at;
* **re-read whenever the workspace changes** (`useWorkspaceRevision`), which is
  what "stays in step with its source" means when nothing was copied;
* **the source is one click away** — a note path links to that note's page.

### 4. An export carries the passage

The note's export resolves includes before the document leaves, so what is on
screen is what is written out — and a directive that could not be expanded is
exported **as written**, the same rule the reader follows.

## Consequences

* **Measured in the running application** (real browser, `demo` workspace): a
  directive typed into 技术调研报告 draws `来自 notes/间隔重复.org` under it with
  that note's content — headings, its table, its checkboxes, its `TODO`;
  editing the source (a line appended to 间隔重复) changes the passage in the
  report with **nothing written into either file**; and exporting the report as
  Markdown writes **954 characters containing the passage** and **no
  `#+INCLUDE:` line** (`/tmp/include-live-preview.png`, `/tmp/include-followed.png`,
  `/tmp/include-export.md`).
* **The feature is Org's, not ours.** A user who already writes `#+INCLUDE:` in
  Emacs gets the same thing here, which is the whole reason not to invent an
  embed syntax.
* **`B9`'s first member is done**, and the rest of US5's list is unchanged: the
 常驻 preview modes, the web-link card, iframes, code-block copy.
* **Named, not hidden**: the reading surfaces that are not the editor (hover
  previews of a note, entry cards, the workbench's material cards) still show the
  raw directive — they render text they were handed, and resolving there is the
  same hook applied in three more places; no `:minlevel`/`:maxlevel`/`:start`/
  `:end`, no including a binary, no `#+INCLUDE:` of a *section of the current
  document* (that is what `#+NAME:` links already do, `ADR-0018`), and no
  interface for "this include is broken" beyond the sentence in place.

## Alternatives considered

* **Copy the passage into the note when the directive is written.** Rejected: it
  is stale the moment the source changes, and it hides the copy from the reader
  (`ADR-0002`).
* **A new embed syntax** (`[[embed:…]]`, `![[…]]`). Rejected: Org has one, the
  users this product is for already write it, and a second syntax is a second
  thing every surface has to learn.
* **Replace the directive with the passage in live preview.** Rejected: it hides
  where the text came from, and the reveal-on-caret rule would make the source
  flicker in and out as somebody moved through their document.
* **Make the included region editable.** Rejected: it would write into a file the
  user is not looking at, from a surface that does not show that file's other
  lines.
* **Resolve includes in the export package.** Rejected: the export package is a
  pure function of a document (`ADR-0125` §4's "no dependency, no permission"),
  and reading the workspace is the application's job.
* **Resolve in the reading renderer (`OrgText`).** Rejected for now: `OrgText`
  draws text it is handed and knows nothing about carriers; the hook belongs
  above it, which is a change for three surfaces and is recorded above rather
  than pretended.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — the four spellings parsed;
  a note's body rather than its header; every guard (outside the workspace, a
  loop, the depth limit, a missing file, a section that is not there); and a
  nested include expanded.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — the directive
  is offered as a block of its own, at the end of its line, and a line that
  merely mentions the keyword is not one.
* `apps/web/src/shared/components/IncludedText.test.tsx` — the passage is drawn
  with its source named and linked, the note's header is not part of the
  quotation, a section pointer picks one section, a failure is said in place, and
  the passage follows the source when the workspace changes.
* Measured on the running application: the observations in Consequences, with the
  exported Markdown read from disk.
* `pnpm verify` — the whole gate.
