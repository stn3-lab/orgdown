# ADR-0144: A Preview Is One Rule, and It Is the Writing

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `A2`, and the half of `A1` that was never a
  question)
* **Scope**: `apps/web` (`shared/lib/text/preview.ts`, `features/notes-grid/model/note-card.ts`,
  `pages/NotesPage.tsx`, `pages/ClusterBoardPage.tsx`); `F-OE-005`, `F-OE-013`;
  `ADR-0131` ("Named, not hidden (2)": the workbench card was still a raw first line), `ADR-0132`
  (the workbench holds the references, the card is a label), `ADR-0002` (a preview is derived, so
  there is nothing to keep in step)

## Context

Three surfaces show a document the user has not opened: a **card** in the notes feed, a **row**
in the notes list, and a **material** on a workbench canvas. They were three answers to one
question — *let me recognise this without opening it* — and two of them were wrong:

* the notes **list** (the layout `/notes` opens on) showed a **title and nothing else**. The
  user's own words, from the session that started this: *"笔记列表界面显示的标题是从哪里来的？如果
  是显示文件名的话，我觉得可能没有什么意义，用户难以一眼看出来内容是什么"*. The feed had a
  preview; the list — the default — had none, so the most-used surface answered "what is this
  called" and never "what is in it";
* the workbench **card** showed the material's first line **verbatim**: a note beginning with a
  heading read `* 什么时候再看一次` on a canvas, markup and all. `ADR-0131` wrote that down as
  "Named, not hidden (2)" and said unifying it was its own decision.

The preview rule itself (assembled in `note-card.ts`) was good: it drops structure, flattens
markup, and cuts at a sentence or a space. It simply lived in one feature and was used by one
surface.

## Decision

### 1. The rule moves to one place, and everything that previews a document uses it

`shared/lib/text/preview.ts`:

```
plainLine(line)                → one line of Org, as words
readableText(text, skip?)      → the document's prose, flattened to one line
cutPreview(text, limit?)       → cut at a sentence, then a space, never mid-word
previewOf(text, {skip, limit}) → the whole rule
```

`noteCardOf` uses it (the feed and the list), and the workbench's material cards use it. Nothing
about the *result* is stored anywhere: a preview is computed from the file on every read
(`ADR-0002`), which is what makes "change the note, change the preview" true without a cache to
invalidate.

### 2. A preview says what the document says, in the words a reader reads

Structure goes (keywords, drawers, `-----` rules, a table's rule row, a picture on a line of its
own, and the lines of a code block — deliberately only code, because a quote is prose); markup
goes (links show their label, emphasis markers come off, a bullet or checkbox keeps its words, a
headline's trailing `:tag:` list comes off over the same alphabet the headline reader uses).

### 3. The title a surface prints above the preview is skipped

A card prints the document's name; a preview that began by saying it again spends its two lines
repeating them. So the rule takes a `skip`: the notes list and the feed pass the note's title, the
workbench passes the document's label. A line that merely *contains* the title is prose and stays.

### 4. The notes list shows two lines of it, and the row's name is still the note's name

The list is scanned, not read, so the preview is clamped to two lines and the title keeps its own
line above it. The row's accessible name is the **title** (`aria-label`): a link that announced
140 characters of somebody's note would make tabbing through a list unusable. The preview is what
the eye gets; it is not part of the link's name.

## Consequences

* **Measured on the running application** (the demo dataset):
  * the notes list, which used to be five names, now reads
    `周回顾 / 什么时候再看一次 周一早上，和日程表一起。写在日程表之后，因为要先知道这周有什么…`,
    `间隔重复 / 为什么有效 忘记不是失败，是间隔本身在起作用…`, and so on — the preview of the
    layout `/notes` opens on;
  * the workbench's 间隔重复 card, which read `* 为什么有效`, reads `为什么有效 忘记不是失败，是
    间隔本身在起作用。每次"想起来"都在加固那条路径。怎么安排 三个时间尺度就够用了： | 间隔 |
    用在什么上 | 备注 | | 一天 | …` — markup gone, the table's rule row gone, the table's words
    kept;
  * the 顺手记一句 entry's card prints its label once (the entry's own first line is skipped)
    rather than twice.
* **Two of the three surfaces changed.** The feed's cards keep the same excerpt they had, with one
  difference: a card whose body opened with its own title no longer repeats it.
* **The rule's own tests found two defects that had been there since the rule was written**
  (`ADR-0002`'s "remove the fix and the test fails" applied to a preview nobody had looked at):
  1. an **unlabelled internal link** was flattened by the emphasis pass, so
     `[[orgdown://journal/entry-1]]` previewed as `orgdown:journalentry-1` — a word no file
     contains. The words a link shows are now kept out of that pass;
  2. the "horizontal rule" alternative in the structure pattern was written `-\{5,\}`, which in a
     JavaScript regular expression is the literal text `-{5,}` rather than five dashes — so rules
     had never been skipped. The pattern now is `-{5,}` / `={5,}`, and a table's rule row is
     skipped too.
* **Named, not hidden**: this is **not** the AI summary. `A1`'s other half — a summary a local
  agent writes, where it is kept, and when it is refreshed — is still undecided, and this record
  deliberately answers only the part that needed no decision (the note's own opening words). It
  also does not preview *parts* of a document (no "first heading + first paragraph" shape, no
  per-surface excerpts), and it does not touch the agent prompts that send 300–400 characters of
  context (`NotePage`, `suggest-related-prompt`): those are for a model to read, not for an eye to
  scan.

## Alternatives considered

* **Give the list its own shorter preview (one line) and leave the feed's as it was.** Rejected:
  the user's complaint is caused by two answers to one question, and adding a third would be
  answering it three ways. The clamp is the difference between the surfaces (two lines in a row,
  three in a card), not the text.
* **Keep the workbench's "first non-empty line" and improve only the list.** Rejected by
  `ADR-0131`'s own note: a canvas that prints `* 什么时候再看一次` is the same defect for a
  different surface, and the workbench card has *less* room for markup than a card does.
* **Put the preview text in the index** (so a list does not parse bodies). Rejected: a preview is
  derived and must never be a second copy of the text (`ADR-0002`), and the notes list already
  holds the bodies in memory — the parse is a string pass over a document that was read anyway.
* **Make the row's accessible name the title and the preview.** Rejected: a link that reads 140
  characters is a link nobody can tab through; the preview is a description for the eye, and the
  title is the name (the same separation the design system already draws between a control's label
  and what it shows).
* **Skip every table line** (a preview made only of prose). Rejected: a note that is mostly a table
  would then preview as nothing, and a cell is a sentence somebody wrote. Only the punctuation row
  goes.

## Compliance

* `apps/web/src/shared/lib/text/preview.test.ts` — the rule itself: markup off, structure and code
  gone, a quote kept, the title skipped, a link's target left alone, tables' rules dropped, and the
  three ways of cutting.
* `apps/web/src/features/notes-grid/model/note-card.test.ts` — the feed's cards still read like
  writing after the move.
* `apps/web/src/pages/NotesPage.test.tsx` — a list row shows what is in the note, not only its
  name; markup and link syntax are not shown; the title is not repeated; the row's name is the
  note's name.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — a material card reads like writing, and the
  name it prints is not repeated inside its own preview.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/preview-notes-list.png`, `/tmp/preview-workbench.png`).
* `pnpm verify` — the whole gate.
