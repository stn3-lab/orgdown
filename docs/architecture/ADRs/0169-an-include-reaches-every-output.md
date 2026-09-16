# ADR-0169: An Include Reaches Every Output

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B9`; `F-OE-006` US5, `F-OI-001`, `F-OI-004`)
* **Scope**: `apps/api` (`share/page.ts`), `apps/web`
  (`features/journal-export/model/export-bundle.ts`,
  `features/journal-export/use-journal-export.ts`), `packages/orgdown-export`
  (`html.ts`, `markdown.ts`, `docx.ts`); `ADR-0168` (the include itself),
  `ADR-0002` (the text is the truth), `ADR-0118`/`ADR-0155` (the exporters already
  answer one keyword that means content)

## Context

`ADR-0168` made `#+INCLUDE:` work in a note: the directive stays, the passage is
drawn under it, and **the note's own export** carries it. Everything else that
writes a document out was left where it was — and the probe for that record found
the first crack in it: the *published* page and the *journal* exports had no
resolution at all, so a passage the author could see on screen was missing from
the page a reader was sent and from the book they downloaded.

Measuring it turned up a second, older defect underneath. The HTML and Word
renderers drop every **file keyword** as metadata (`#+ATTR_HTML:` deliberately so),
which is right for metadata and wrong for the one keyword that means *content*:
a directive nobody could expand — a missing file, a loop, a path outside the
workspace — vanished from the page with nothing saying so. Markdown had the
same shape and a worse failure: `#+INCLUDE: "…"` starts with `#`, which Markdown
reads as a level-one heading, so the line arrived as a **title**. `#+NAME:` had
already been given exactly this treatment (`ADR-0018`'s test says so in as many
words); the rule had simply never been generalised.

## Decision

### 1. Every output resolves includes where the document is assembled

* **the journal exports** (Markdown, HTML, the EPUB book, the printed PDF) —
  through `withResolvedIncludes` on the bundle, in `useJournalExport`: the four
  exporters all take that one bundle, so this is one step rather than four;
* **the published page** — `renderSharedNote` expands the note before rendering
  it, so the page a reader is sent and the export the author makes are the same
  document (`F-OI-004`'s own promise);
* **the note's own export** already did (`ADR-0168` §4).

A directive that cannot be expanded is **not** substituted with a sentence the
author never wrote, and it is not dropped: it stays the line the user wrote.

### 2. The renderers know the one keyword that means content

`#+INCLUDE:` is read **before** the metadata rule in all three text renderers, so
a surviving directive is drawn:

* HTML: a paragraph (`<p class="include-missing">#+INCLUDE: "notes/gone.org"</p>`),
  escaped;
* Word: a paragraph in the mono face, because it is a directive standing among
  prose;
* Markdown: escaped (`\#+INCLUDE: …`), because `#` at the start of a line is a
  heading there — and the same escape now applies to **every** file keyword that
  reaches the body, which is the generalisation of the rule `#+NAME:` was given.

This is the exporters' existing principle, not a new one: **text becomes text**.
Metadata stays out, and the one keyword that asks for content is content.

## Consequences

* **Verified on the real renderers, with real files**: a published page
  (`renderSharedNote`, the route's own function over a real workspace) whose note
  embeds a section carries that section — and not its neighbours, and none of the
  included file's header; a note that embeds a file which is not there is
  published with the directive **visible** rather than with a paragraph missing;
  and the bundle every journal exporter takes is resolved for entries and notes.
  **And measured in the running application** (real browser, `demo` workspace):
  an entry written as `#+INCLUDE: "notes/间隔重复.org::* 为什么有效"` exports as
  Markdown **carrying that section and no directive** (`817` characters), while
  the entry's own card still shows the line — which is the gap this record leaves
  named above rather than a difference of opinion about it.
* **One seam per output**: the app has one function for the journal's bundle and
  one line in the share route — no exporter learned about carriers, and
  `packages/orgdown-export` stayed a pure function of the text it is handed.
* **A pre-existing Markdown defect is fixed**: any file keyword in a document's
  body used to arrive as a Markdown heading (`#+ATTR_HTML: …` and friends). It now
  arrives as the line the author wrote.
* **`ADR-0168`'s promise is now true everywhere a document leaves**, and its
  remaining gap is unchanged and still named: the surfaces that *render* the app
  (a note's hover preview, an entry card, a workbench material card) show the raw
  directive until the same resolver is applied there.
* **Named, not hidden**: no resolution in the hover preview / entry card /
  workbench card; a directive that failed is drawn as itself rather than with an
  explanation (the app's reader says why; a stranger's copy says only "something
  was meant to be here"); EPUB inherits the HTML rule because the book is built
  from the same renderer.

## Alternatives considered

* **Resolve inside `packages/orgdown-export`.** Rejected: that package is a pure
  function of a document (`ADR-0125` §4: no dependency, no permission), and
  reading a workspace is the application's and the service's business.
* **Write a sentence into the exported document** ("这一句没能展开：…"). Rejected:
  it puts prose the author never wrote into their document, and on a published
  page it would describe a file on somebody else's machine.
* **Drop the directive and say nothing** (what HTML and Word did). Rejected:
  that is the silently-missing paragraph this record exists to prevent
  (`ADR-0145`'s rule, applied to output).
* **Leave Markdown exactly as written.** Rejected: `#+INCLUDE: "x"` becomes a
  level-one heading, which is a *worse* lie than dropping it — the document gains
  a title.
* **Teach only `#+INCLUDE:` to escape in Markdown.** Rejected: the same defect
  applies to every file keyword, and one rule for all of them is one rule to
  keep.

## Compliance

* `apps/api/src/share/page.test.ts` — a published page carries the section its
  note embeds (and not its neighbours), and a directive nobody can expand is
  published as written.
* `apps/web/src/features/journal-export/model/export-bundle.test.ts` — the bundle
  every journal exporter takes has its entries and notes resolved, a failed
  directive is left exactly as written, and a bundle with nothing to resolve is
  untouched.
* `packages/orgdown-export/src/html.test.ts` — an unexpanded include is drawn and
  other keywords are still dropped.
* `packages/orgdown-export/src/markdown.test.ts` — a file keyword is escaped
  rather than becoming a heading.
* `packages/orgdown-export/src/docx.test.ts` — an unexpanded include is written
  into the document.
* `pnpm verify` — the whole gate.
