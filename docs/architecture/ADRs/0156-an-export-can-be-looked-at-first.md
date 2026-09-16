# ADR-0156: An Export Can Be Looked At Before It Is Written

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C7`; `F-OI-001`)
* **Scope**: `apps/web` (`features/journal-export/model/export-preview.ts`,
  `features/journal-export/components/ExportPreviewDialog.tsx`, `pages/NotePage.tsx`);
  `F-OI-001`, `F-OI-002`; `ADR-0118` (a document that leaves carries its own
  addresses), `ADR-0155` (a document can ask for its own contents), `ADR-0064`
  (one highlighting engine), `ADR-0085` (deterministic exports)

## Context

Two previews already existed, and neither answered the question the export menu
raises. The **layout** preview in settings (`exportPreviewHtml`) renders a
*sample* document — deliberately, so that changing paper or theme does not depend
on what happens to be open — and its own caption says so: "这是示例内容…导出你自己的笔记时是
同一套排版". The **print** path opens a window for PDF, which is a preview of the
print job rather than of the file.

What was missing is the question a person asks while the menu is open: *what does
my note become?* Choosing between Markdown and HTML, between a theme and a
margin, or checking whether a `#+TOC:` line did what it says, all meant writing a
file to disk and opening it. A format is a decision about what leaves the
application, and a decision nobody can see is a guess.

## Decision

### 1. The preview is the export, by construction

`previewExportText(doc, format, layout)` calls **the same function the download
calls** (`exportDocumentDownload`) and returns its text. There is no renderer
written for the dialog: a second one would be a copy of the first, and copies
drift — the failure mode this repository has refused everywhere else (one
grouping rule for exports, `ADR-0063`; one highlighting engine, `ADR-0064`; one
rule for a link's address, `ADR-0118`).

The test states the claim as a claim about one function rather than about two:
the preview's text and the download's text are compared character for character.

### 2. The note page's export menu offers it, next to the formats

`预览…` sits in the same menu as `整篇（Markdown）`/`（HTML）`/`（Word）`/`（EPUB）` and
`只导出某一节…`, on the same scope: the whole note, built by the same
`noteDocument({ title, body: current })` call — including unsaved edits, because
the export would take them too.

### 3. Two shapes are shown, and the other two are named

* **HTML** in the paper's own proportions, in a sandboxed frame (`sandbox=""`,
  no scripts, no forms, no navigation — the same discipline the layout preview
  uses), so the page shape and the theme are visible, and a long note scrolls
  inside the page it is standing on.
* **Markdown** as its own source, in a monospace block: the point of the
  Markdown export is the text, so the text is what is shown.
* **Word and EPUB are not previewed** and the dialog says so — "Word 与 EPUB 带的是
  同一份内容，排版由它们自己决定" — because they are packages, and a package is
  not something a frame can show. A fake preview would be worse than none.

### 4. The layout is the workspace's own

The same `exportLayout` object the download is given is handed to the preview, so
a preview cannot show A4 while the file is written as Letter. This is also what
makes the setting meaningful: it can now be judged against a real document rather
than only against the sample.

## Consequences

* **Measured on the running application** (`demo` dataset, real browser): a note
  whose body begins with `#+TOC: 2` was previewed from its own export menu.
  * The HTML preview shows the document's own headings —
    `间隔重复, 目录, 为什么有效, 怎么安排 :方法:, TODO 把这套安排整理成模板, 下次是哪天，让 Org 算, 相关` —
    with the contents list's rows (`为什么有效`, `怎么安排`, …) as links, and its
    first paragraph is the note's
    (`忘记不是失败，是间隔本身在起作用。每次"想起来"都在加固那条路径。`).
  * Switching to Markdown shows the file's source:
    `# 间隔重复`, `### 目录`, `- [为什么有效](#为什么有效)`.
  * The headings and rows are exactly what the download writes, because the two
    call the same function (`ADR-0155`'s list is what the export produces).
* **A format choice is now a decision someone can see**, which is the point the
  layout preview made for paper and themes (`F-OI-002` US-OI-002.5) and this
  record makes for the document.
* **Named, not hidden**:
  * **No Word or EPUB preview** (§3).
  * **No preview for a section or a text selection**: the dialog takes a whole
    document, and the section picker already shows the subtree it would export.
  * **No preview in the timeline's export menu**, where the scope is a *bundle*
    of entries and notes rather than one document (`F-OI-001` US-OI-001.2). The
    same function would render it; the surface has not been designed.
  * **Nothing is rendered from a live URL**: the frame is given the file's own
    text through `srcDoc`, so the preview cannot reach the network.

## Alternatives considered

* **A renderer written for the dialog** (a lighter HTML view, or the app's own
  `OrgText`). Rejected: the reading surface is not the export — different
  typography, different links, no page — and a preview that shows something else
  is a second answer to "what will this look like".
* **Reuse the layout preview's sample and add the user's body to it.** Rejected:
  a document is not a sample with a body; its own title, its own anchors and its
  own table of contents are part of what is being judged.
* **Preview the Markdown as rendered Markdown.** Rejected: the Markdown export's
  value is that it is plain text somebody else's tools read, and showing a
  rendering of it would hide the thing being exported.
* **Open a new window** (as the PDF path does). Rejected: this is a glance inside
  a decision that is already being made in a dialog, not a document to print; a
  window that has to be closed is a heavier interruption than the menu it came
  from.

## Compliance

* `apps/web/src/features/journal-export/model/export-preview.test.ts` — the
  preview's text equals the download's text for both text formats, it shows the
  document at hand rather than the sample, and it follows the workspace's layout.
* `apps/web/src/pages/NotePage.test.tsx` — the menu offers `预览…`, the dialog
  shows the exported document (title, body, page rule) in a frame, and switching
  to Markdown shows the file's source.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/export-preview-html.png`, `/tmp/export-preview-markdown.png`).
* `pnpm verify` — the whole gate.
