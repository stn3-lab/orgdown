# @orgdown/orgdown-export

Render Org Mode text into documents that leave the application (`F-OI-001`).

This is the output end of the capture loop. It reads text and produces text; it
never writes to the workspace, and it holds no state, so a rendering bug can
never damage what the user wrote.

## What is here today

* `html` — an Org fragment to HTML, plus a standalone document wrapper. Headlines,
  lists, checkboxes, source and quote blocks, horizontal rules, tags, inline code,
  links, **tables** (with the rule deciding headings and column alignment) and
  **footnotes** (numbered, with the definitions listed at the end). A `#+CAPTION:`
  becomes the table's own `<caption>`; a drawer's **text** is kept in a labelled
  section while its `:NAME:`/`:END:` markers are not; `#+ATTR_HTML:` is
  deliberately ignored, because attributes written in a note are text this
  renderer will not turn into markup.
* Every heading leaves with the **anchor the application's own section references
  use** (`<h2 id="记忆">`), so `?section=记忆`, a `[[orgdown://…#记忆]]` link and a
  `#记忆` in the downloaded page name the same section (`ADR-0118`). `sectionAnchors`
  is that rule, and it is also what decides which sections a book lists: a heading
  whose derived name the document already spent on a `#+NAME:` block carries no id
  and no table-of-contents row.
* `epub` — a document, or a set of notes, as a book. A collection opens on a title
  page, each chapter starts on a fresh screen, and the navigation lists each
  chapter with its own sections under it (`ADR-0086`, `ADR-0101`, `ADR-0118`).

## Rules

* **Every value that reaches the output is escaped**, and link targets are
  restricted to schemes we know are safe. Rendering user text into HTML without
  that is how an exporter becomes an injection point.
* **Rendering never edits the source.** Unsupported constructs fall back to
  their original text rather than being dropped (`F-OE-003` AC10).
* **Structure is read in `@orgdown/orgdown-core`, rendering is not.** What counts
  as a table row, a rule or a footnote definition is one definition shared with
  the Markdown export; an HTML `<table>` and a Markdown `| --- |` are two answers
  to the same question, not two questions.
