# ADR-0079: A Page and an Outline Are Read Conservatively

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import` (`src/html.ts`, `src/opml.ts`, `src/markdown.ts`
  `KeptLine.reason`); `apps/web` (`features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`); `F-DP-006` US1 AC1/AC3/AC4;
  `ADR-0075` (an import says what it could not read), `ADR-0077` (a folder arrives with
  its pictures), `ADR-0002` (the files are the truth); `docs/guides/importing-notes.md`;
  R58 (pandoc is the universal converter, and we do not shell out to it)

## Context

`ADR-0075` gave the import one shape and one promise: a foreign file is turned into an Org
note **before anything is written**, and everything the converter could not read is said in the
plan rather than dropped quietly. It shipped reading Markdown (and carrying plain text across
untouched), which is what a second brain is most likely to be leaving behind — and left the
other half of `F-DP-006` US1 open: AC3 (HTML) and AC4 (OPML), and with them the formats the PRD
names in AC1 (`.txt`, `.md`, `.html`, `.opml`).

Two of those formats are not small variations of Markdown:

**HTML is a markup language for a renderer.** A page has a language, a stylesheet, scripts,
forms, embedded media and a DOM that no text file can carry. The question is not "how do we
read HTML" but **how much of a page is a document**, and which parts we are prepared to say we
did not carry.

**OPML is nothing but an outline.** A tree of `<outline>` elements, with `text` as the label and
`_note` as the text under it, is not *like* Org's shape — it is Org's shape. The interesting
question is the opposite one: not whether the structure survives, but what a converter should
do with the attributes that are neither text nor structure (`xmlUrl`, `htmlUrl`, `type`, a
drag-and-drop id).

## Decision

### 1. The file's name chooses the reader, and nothing else does

`import-notes.ts` reads a file with the reader its extension asks for: `.md` / `.markdown` /
`.mdown` / `.mkd` as Markdown, `.html` / `.htm` as HTML, `.opml` as OPML, and **everything else
as the text it is** — including `.txt`, which stays unconverted (`ADR-0075`), and including
`.xml`.

That last exclusion is deliberate. `.xml` is a container, not a format: a file called
`config.xml` or `sitemap.xml` may be anything at all, and reading somebody's configuration as
an outline of their notes is a worse answer than importing it as text. `.opml` is the extension
that says what it holds.

Sniffing the content was considered and rejected: a conversion the user cannot predict from the
file they chose is a conversion they cannot refuse, which is the whole point of the plan step.

### 2. HTML is read as a document, not rendered

`html.ts` walks tags with a small stack — a **migrator, not a browser** — and maps the elements
a *note* is made of:

| HTML | Org |
| :--- | :--- |
| `h1` … `h6` | `*` … `******`; the first `h1` becomes the title |
| `p`, `div`, `section`, `article` | paragraphs |
| `ul` / `ol` + `li`, nested | `-` and `1.` items, indented |
| `blockquote` | `#+BEGIN_QUOTE` … `#+END_QUOTE` |
| `pre` (+ `code class="language-x"`) | `#+BEGIN_SRC x` … `#+END_SRC` |
| `strong`/`b`, `em`/`i`, `del`/`s`, `code` | `*…*`, `/…/`, `+…+`, `~…~` |
| `a href`, `img src alt` | `[[href][text]]`, `[[src][alt]]` |
| `table`, `tr`, `td`/`th` | an Org table, with a rule under its first row |
| `hr`, `br` | `-----`, a space |

Three things are **reported rather than guessed**:

* `script`, `style`, `noscript` and `template` are **dropped** — their content is not writing —
  and named in the plan (`dropped`), because dropping something silently is a claim that
  nothing was there;
* `video`, `audio`, `iframe`, `svg`, `canvas`, `object` and `embed` are **not carried**
  (`embedded`): whatever words they contain are kept, and the element is named;
* form controls (`form`, `input`, `button`, `select`, `textarea`) have no Org, so they are kept
  as HTML text and reported, like any other tag we do not map.

Entities are decoded (`&amp;`, `&#8212;`, `&#x2014;`) because they are text; CSS — classes, ids,
inline styles — is dropped because it is appearance, and appearance is the application's
(`docs/design-system.md`), not the import's.

There is no DOM: a browser's parser would need a browser, would repair markup differently in
each one, and would answer questions about layout that a note does not ask. A stack of tags is
something we can test on the command line, and its behaviour does not depend on who is running
it.

### 3. OPML is already the shape of a document

`opml.ts` turns depth into stars (`<outline>` nested one step inside another is one more `*`),
`text` (or `title`) into the heading, `_note` into the body under it, and `xmlUrl` / `htmlUrl`
into links, because in an outline of subscriptions the attribute *is* the content.
`<head><title>` names the note, so its first heading does not have to.

`type` is read and ignored (it says what the outline is, not what it contains). Any **other**
attribute — a version, a drag-and-drop id — is reported **once for the document** rather than
per element: it is one fact about the file, and printing it eleven times is the same sentence
eleven times.

An `<outline>` with no `text` writes no heading, but it still *contains* what is written inside
it, so the depth it contributes stays. Inventing a level there would be the converter
disagreeing with the tree it read.

### 4. The report grows two words

`KeptLine.reason` gains `dropped` and `embedded`, and the plan's one-line summary says both in
the user's own language: 「1 处脚本或样式没有导入」 and 「1 处音视频或画布没有导入」, beside the
existing 「N 处 HTML 原样保留」 and 「N 张图片只留了链接」. The count is of what the converter
*read*, not of what it would have liked to read: a `<form>` and the `<input>` inside it are two
things it could not turn into writing, and the plan says two.

Media keep working exactly as `ADR-0077` left them, for HTML as well as Markdown: `img src`
becomes `[[src]]` in the converted body, the plan resolves that path against the note's own
folder, and only what a note points at is copied into `journal/attachments/`.

## Consequences

* `F-DP-006` US1 AC1 is met in the formats it names that we intend to support (`.txt`, `.md`,
  `.html`, `.opml`); AC3 and AC4 are answered by this record, and AC5–AC7 (ENEX, Notion, DOCX)
  remain open.
* A migrated page keeps its headings, paragraphs, lists, quotes, source blocks, emphasis,
  links, pictures and tables, and the plan lists what it did not: scripts and styles,
  embedded media, form controls.
* An OPML outline arrives as a document whose shape *is* its outline — which is also what
  `F-OE-004` draws, so a subscription list imported this way is navigable the moment it lands.
* The converter still promises only its own mapping table. A page whose structure comes from
  CSS (a grid of `<div>`s, a table built from `<div>`s) arrives as a run of paragraphs, and no
  part of this record claims otherwise: R58 remains the answer for anyone who wants a better
  converter, and `docs/guides/importing-notes.md` still tells them the command.
* Three readers now share one `ImportedMarkdown` shape, so the page, the dialog and the plan did
  not change for the second and third format — which is the cheapest possible answer to "we will
  want ENEX and DOCX too".

## Alternatives considered

* **`DOMParser`, or a real HTML parser library.** It would repair broken markup the way one
  browser does, and it would put a browser's DOM in the middle of a text conversion. The
  elements we map are the ones a note is made of; the rest is reported either way.
* **Treat every `.xml` as OPML.** One line less, and it would read a sitemap, an RSS feed or an
  application's settings as a note.
* **Convert HTML to Markdown first, then run the Markdown reader.** Two converters in a row,
  and the second one's promises (`ADR-0075`) would then have to cover constructs the first one
  invented.
* **Drop `script` and `style` without reporting them.** The first version of anything that
  silently deletes a `<style>` block ends with the user asking where the CSS went. The report is
  cheap; the surprise is not.
* **Carry `video` / `audio` / `iframe` as links.** A link to a `<video>` that is not a file link
  is a link that cannot be followed; saying "this was here and we did not carry it" is the
  honest version, and it is what the plan does.
* **Report every unread OPML attribute on its own line.** Eleven identical sentences is one
  sentence.

## Compliance

* `packages/orgdown-import/src/html.test.ts` — the mapping table row by row: headings (with the
  first `h1` becoming the title), paragraphs, nested and ordered lists, quotes, source blocks
  with the language a class names, emphasis, links, rules, tables, entities, dropped and
  embedded elements, form controls, and offsets in the tokenizer.
* `packages/orgdown-import/src/opml.test.ts` — depth to stars, `_note`, feeds and pages as
  links, `<head><title>`, `title` where a writer used it, a nameless element's depth, leaves
  against branches, whitespace between elements, and an unread attribute reported exactly once.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — an `.html` file is read as
  HTML and says what it could not carry; the picture a page points at is copied like the one a
  Markdown note points at; an `.opml` file is read as headings; an `.xml` file is **not** read as
  an outline; and the two new reasons appear in the summary line.
* `apps/web/src/pages/NotesPage.test.tsx` — a `.html` file and an `.opml` file go through the
  dialog: the plan says two notes will be created, nothing is on disk before 导入, and afterwards
  `notes/间隔重复.org` and `notes/订阅.org` hold the converted Org.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): the file picker's `accept` is `.md,.markdown,.mdown,.mkd,.txt,.html,.htm,.opml`;
  handing it an exported page (`h1`, `strong`, `ul`, `blockquote`, `pre > code.language-*`,
  `img`, `video`, `form > input`, a `<style>`) and an OPML subscription list produces the plan
  「会新建 2 篇笔记」 with 「间隔重复 · 来自 间隔重复.html · 1 处脚本或样式没有导入 · 1 处音视频或画布没有导入 ·
  2 处 HTML 原样保留 · 1 张图片只留了链接（文件没有复制）」 and 「我的订阅 · 来自 订阅.opml」 — the OPML
  note is named by its own `<head><title>`, not by its file name.
* `pnpm verify` — the whole gate.
