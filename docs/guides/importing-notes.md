# Bringing Notes In

You already have notes somewhere else. OrgDown can read them into `notes/` as
ordinary Org files — editable, linkable and searchable the moment they land.

## What to do

1. Open **文稿** and press **导入文稿**.
2. Choose Markdown (`.md`, `.markdown`), HTML (`.html`), OPML (`.opml`) or plain
   text (`.txt`) files — several at once is fine — or choose a **folder**, which
   is what a vault is. A line under the buttons says where the work has got to
   (`正在读取 42/300`).
3. Read the plan. It says what each file will become, what could not be read, and
   which files were empty.
4. Press **导入**. The whole batch is **one action**: one `Cmd+Z` takes it back.

## What is converted

Markdown is turned into Org, one construct at a time:

| Markdown | Org |
| :--- | :--- |
| `# H1` … `###### H6`, and `===`/`---` underlines | `*` … `******` |
| `**bold**`, `_italic_`, `~~struck~~`, `` `code` `` | `*bold*`, `/italic/`, `+struck+`, `~code~` |
| a fenced block | `#+BEGIN_SRC lang` … `#+END_SRC` |
| `> quote` | `#+BEGIN_QUOTE` … `#+END_QUOTE` |
| `- item`, `1. item`, `- [x] item` | `- item`, `1. item`, `- [X] item` |
| `[text](url)`, `![alt](src)` | `[[url][text]]`, `[[src][alt]]` |
| a GFM table, `---` | an Org table, `-----` |
| `[^note]` | `[fn:note]` |
| YAML front matter | `#+KEY: value`, with `title` becoming `#+TITLE:` |

The first level-one heading becomes the note's **title**, unless the front matter
already named one. A file with neither is named after the file.

**Pictures and other media come with the notes.** Choosing a folder copies the
files the notes point at into `journal/attachments/` and points the notes at the
copies, so an imported note draws its own picture. Only what a note *uses* is
copied — a vault's `assets/` folder can be gigabytes — and the plan says how many
files it is leaving behind. Media nothing references is named in the plan rather
than copied.

The notes are one action: one `Cmd+Z` takes them back. The copied media is **not**
in the undo history, because attachment files never have been, and the dialog
says so rather than leaving you to find out.

A plain text file is **not** converted: it was not written in Markdown, and your
`**stars**` are stars.

## Exported pages (`.html`)

An exported page is read as a document, not rendered as one:

| HTML | Org |
| :--- | :--- |
| `h1` … `h6` | `*` … `******`; the first `h1` becomes the title |
| `p`, `div`, `section`, `article` | paragraphs |
| `ul` / `ol` / `li`, nested | `-` and `1.` items, indented |
| `blockquote` | `#+BEGIN_QUOTE` … `#+END_QUOTE` |
| `pre`, `code class="language-x"` | `#+BEGIN_SRC x` … `#+END_SRC` |
| `strong`, `em`, `del`, `code` | `*bold*`, `/italic/`, `+struck+`, `~code~` |
| `a href`, `img src` | `[[href][text]]`, `[[src][alt]]` |
| `table` | an Org table |
| `hr`, `br` | `-----`, a space |

Entities are decoded (`&amp;`, `&#8212;`). CSS is not carried: classes, ids and
inline styles are appearance, and appearance is this application's.

Three things are reported in the plan rather than guessed at:

* **scripts and stylesheets** (`script`, `style`, `noscript`, `template`) are not
  writing, so they are left out — and named, so nothing disappears quietly;
* **embedded media** (`video`, `audio`, `iframe`, `svg`, `canvas`) is not carried:
  the words inside it stay, the element is named;
* **form controls**, and any tag this converter does not know, are kept as HTML
  text — which is what 「N 处 HTML 原样保留」 counts.

A page whose structure comes from CSS (a grid of `<div>`s, a "table" built out of
`<div>`s) arrives as a run of paragraphs. That is the limit of reading the markup
instead of the rendering, and it is stated here rather than discovered later.

## Word documents (`.docx`)

A Word file is a package, not text, so it is read from its bytes: the parts are
unpacked and `word/document.xml` is walked with a mapping table.

| Word | Org |
| :--- | :--- |
| a paragraph style named `Heading N`, or an outline level | `*` … `******` |
| the document title (or the first heading) | the note's `#+TITLE:` |
| a bullet or numbered list | `-` / `1.` items, indented, **numbered as Word counted** |
| bold, italic, underline, strikethrough | `*bold*`, `/italic/`, `_underline_`, `+strike+` |
| a hyperlink to `http`, `https` or `mailto` | `[[url][text]]` |
| a table | an Org table (with a rule row only when Word marked a header row) |

**Pictures and embedded objects are not taken out of the package.** They live inside the
`docx`, and the import copies the files you actually have on disk; the plan says how many it
left behind, so you know what to add by hand. Everything else in the document arrives.

A heading is recognised by Word's own structure — the outline level, or a style named
`Heading N` — rather than by bold text, so a document that uses bold for emphasis does not
arrive with headings nobody wrote.
## Outlines (`.opml`)

OPML is already the shape of a document, so the conversion is the shape:

| OPML | Org |
| :--- | :--- |
| an `<outline>` nested inside another | one more `*` on the heading |
| `text` (or `title`) | the heading's text |
| `_note` | the text under the heading |
| `xmlUrl`, `htmlUrl` | `[[…]]` links under the heading |
| `<head><title>` | the note's `#+TITLE:` |

`type` is read and ignored. Any other attribute — a version, a drag-and-drop id —
is reported once for the whole file, because it is one fact about the file and not
one fact per row.

**A file called `.xml` is not read as an outline.** Only `.opml` is: `config.xml`
and `sitemap.xml` may be anything at all, and importing somebody's configuration
as a list of notes is worse than importing it as text.

## What is not converted, and is reported

The plan names these, per file, before anything is written:

* **Images keep their link; their file is not copied.** If you chose *files*
  rather than a folder, a picture stays a link to a path that is not in the
  workspace; move the file in and add it as an attachment when you want it drawn.
  Choose the **folder** and its pictures come with it.

Also not carried over, and worth knowing: a link's `"title"`, reference-style
links (`[text][ref]`), and Markdown's escape characters. A front-matter list
keeps its brackets (`tags: [a, b]` becomes `#+TAGS: [a, b]`) — the value is kept
as it was written, because we do not parse YAML.

## If you have a lot of files, or a format that is not here

[Pandoc](https://pandoc.org/MANUAL.html) converts between Markdown, HTML, OPML
and Emacs Org mode, and it is a better converter than this one:

```bash
pandoc -f gfm -t org -o notes/my-note.org my-note.md
```

A workspace is a folder, so a file written that way is a note as soon as it is
there. OrgDown does not run pandoc for you, and the reason is this page's own
promise: the plan above is about *our* converter, and a preview that depended on
a program we do not ship would be a promise we cannot keep.
