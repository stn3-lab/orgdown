# ADR-0208: A Byte File Is Not a Passage

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last item `B9` recorded: "embedding
  binary files" was listed as not done rather than decided)
* **Scope**: `packages/orgdown-core/src/org/include.ts` (`resolveInclude`,
  `MEDIA_DESCRIPTION`), `include.test.ts`,
  `scripts/include-binary-probe.mjs`; `ADR-0168`/`ADR-0190`/`ADR-0206`/`ADR-0207`
  (includes), `ADR-0080` (attachments are `file:` links), `ADR-0002`

## Context

`#+INCLUDE:` reads a file as text. What happens when the file is not text was the
one case `B9` had left as "not done", and the answer Org gives is not one to
copy: measured on Emacs 31.1, `#+INCLUDE: "pic.png"` inserts the PNG's own bytes
into the buffer — replacement characters, a stray newline and all. This
application did the same thing through its reader, so:

```org
#+INCLUDE: "journal/attachments/shot.png"
```

put garbage in the middle of a note, and nothing on screen said why. The picture
had a spelling of its own the whole time — `[[file:…]]`, which every surface
draws as the picture (`ADR-0080`) — and the wrong one was the one that produced
output instead of a sentence.

## Decision

### 1. A file this application stores as bytes is refused, by name

`mediaKindOf` already knows which paths this workspace keeps as bytes: pictures,
recordings, clips and PDFs (`F-CI-002`, `F-CI-005`). A directive naming one is
refused with a sentence that says **what the file is** and **which spelling to
use**:

```
这里没有再展开：「journal/attachments/shot.png」是一张图片，不是文字。
正文里引用它用 [[file:journal/attachments/shot.png]]。
```

### 2. The refusal comes before the read

What the file *is* decides what a directive does with it, so the check runs
before the reader is asked — a file nobody can use is a read nobody should
spend. It also means a directive naming a picture is refused as a picture
whether or not the bytes are there, which is the useful half: the author's
mistake is the directive, not the file's address.

### 3. And a NUL byte is refused too

The general case behind it: a name does not say what a file is, and a file full
of NULs is bytes somebody renamed. Text that carries one is refused as well
(`这个文件不是文本（读到的是字节）`), so a `.bin`, a renamed archive or a
half-written download cannot arrive as replacement characters in the middle of a
note.

## Consequences

* A directive naming a picture tells the reader what to write instead, in the
  place where they wrote the wrong thing. The line itself stays in the entry's
  text, so the note can be fixed where it is.
* **This is a deliberate difference from Org**, which inserts the bytes. The
  reason is that Org's answer is a document nobody can read, and this
  application's surfaces have somewhere better to send a picture (`ADR-0080`);
  the difference is recorded here rather than in the parity file, whose job is
  to pin where the two behave the same.
* Nothing about a text include changes, and no workspace file is written by any
  of this: a refusal is a sentence, not an edit.

### Named, not hidden

* **The list of byte kinds is `mediaKindOf`'s**, which is extension- and
  media-type-based: an unknown binary extension with no NUL in its first bytes
  would still be spliced in. The NUL check catches the common ones; a full
  content sniff is a different decision (how much of the file to read, what to do
  with a partly binary document) and is not made here.
* **A picture is not embedded by the directive.** Org can wrap an include in a
  `#+BEGIN_EXPORT` or `:block`, which changes how the file's *text* is treated
  and not what kind of file it is; the way to put a picture in a note here is the
  link the attachment system writes, and that is what the refusal names.
* **PDFs are refused as passages too**, although the reading surface can show one
  beside a note (`F-OE-006` US1): reading a PDF as Org text is not reading it.

## Alternatives considered

* **Copy Org: insert whatever the file holds.** Rejected: it produces a note that
  is not text, in an application whose whole premise is that the text is the
  document (`ADR-0002`).
* **Refuse silently** (drop the directive). Rejected: that is the failure mode
  every include guard in this module exists to prevent — a document quietly
  missing a paragraph.
* **Refuse only when the read succeeds** (check after reading). Rejected: it
  spends a read on a file whose kind already decided the answer, and it makes a
  missing picture say "no such file" rather than "that is a picture".
* **Embed the picture** (`#+INCLUDE:` a PNG renders it). Rejected: the directive
  means "read this file as text" everywhere else in this module, and a second
  meaning would be a silent change of what an author wrote.
* **Sniff the whole file for binary content.** Rejected for now: the two rules
  above catch what a workspace actually holds, and a full sniff raises questions
  (how much to read, what to do with a mostly-text file) that belong to their own
  decision.

## Compliance

* `packages/orgdown-core/src/org/include.test.ts` — a picture is refused by name
  with the sentence naming `[[file:…]]`, **the reader is never called**
  (`reads === 0`), the returned text is the line as written, a PDF and a
  recording each say what they are, and text with a NUL in it is refused
  whatever it is called.
* `node scripts/ui-probe.mjs scripts/include-binary-probe.mjs --seed demo` — the
  real application: an entry whose directive names a picture shows the sentence
  and the spelling, and a control entry quoting a note still draws the passage.
  **With the media refusal removed the probe fails** (the card never shows it).
* `pnpm verify` — the whole gate, which packages and checks the application.
