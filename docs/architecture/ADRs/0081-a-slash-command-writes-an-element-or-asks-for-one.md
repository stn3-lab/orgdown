# ADR-0081: A Slash Command Writes an Element, or Asks for One

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/slash-commands/{model/slash-menu.ts, components/SlashMenu.tsx}`,
  `pages/NotePage.tsx`, `widgets/journal-stream/JournalComposer.tsx`); `F-OE-015`, `F-CI-002`
  US1 AC4; `ADR-0080` (a note takes attachments the way the capture box does), `ADR-0075` (an
  import says what it could not read — the same habit of naming what the program did);
  `docs/design-system.md` §7

## Context

`F-OE-015` shipped with the elements a line can become — a task, a bullet, a numbered item, a
quote, a code block, and (in a document) a heading — and listed three it did not have: `/表格`,
`/分割线` and `/图片`.

Two of those are text, and one is not. A table and a rule are insertions like the others: the
command knows the characters. A picture is not: there is nothing to write until the user has
chosen a file, and the file has to be **stored** before a link to it can exist (`ADR-0012` §6) —
which is exactly what the paste path already does (`ADR-0080`).

There was also a smaller problem underneath. A command's insertion used `|` to say where the
caret should land, and a table is made of `|` characters — a marker that can be part of the text
is a marker that can point at the wrong cell.

## Decision

### 1. A table and a rule join the shared list

```text
/table   表格    | ‸ |  |
                  |---+---|
                  |  |  |
/rule    分隔线  -----
```

Both live in `SLASH_COMMANDS`, so the capture box offers them too: a table and a horizontal rule
are as much a part of an entry as a list is. The list stays two lists, and the difference is
still only the headings — a `*` line inside an entry is text, and offering `/h1` there would
promise something Org does not do (`F-OE-015`).

The table is a header row, a rule and one empty row, with the caret in the **first cell**: a
column's width is decided by what is written in it, so writing is the first thing that can
happen.

### 2. The caret marker is not a character the text can contain

The marker moves from `|` to `‸` (U+2038, a typographic caret). It is still one convention in
one place: a mark in the insertion string that is stripped before writing and turned into the
caret's offset. Using a character a table is full of would have made `/table` place the caret
after the first pipe of its own skeleton.

### 3. A command may ask for something the text cannot carry

`SlashCommand` gains an optional `action`, and the first one is `attach`:

* the command carries no text, so applying it **removes its own fragment** and leaves the caret
  where the slash was — the only place the user pointed at;
* the host then opens a file picker (`/图片` in a note); the chosen files go through the same
  `useAttachmentStore` the paste path uses (`ADR-0080`), so the file is written first and the
  link lands at that caret;
* `/图片` is offered by a **document** only. The capture box already takes a paste and a drop,
  and giving it a picker of its own is a separate decision with its own surface (its footer
  already holds the template and recording controls). The document list keeps it beside the
  headings it already owns.

The menu itself is unchanged: a row is a row, and the difference between "writes text" and
"asks for a file" is the host's business, not the list's.

## Consequences

* A note can be written keyboard-only all the way down to a table and a picture: `/table`,
  `/rule`, `/image` (or `/表格`, `/分割线`, `/图片`), with the caret where the writing continues.
* The capture box gains `/table` and `/rule` for free, because they are text; that is the
  intended shape of the shared list.
* `applySlashCommand` and `slashInsertion` keep their contract, so the composer's existing tests
  still pass — the refactor is one field and one branch.
* A pasted-or-chosen picture in a note draws as itself once the caret leaves the line
  (`ADR-0044`, `ADR-0080`), so "/图片 之后什么都没发生" never becomes a user's question.
* Still missing, and named here: a picker in the capture box, `/AI续写`-style commands, and the
  grouping or "recently used" ordering the PRD mentions.

## Alternatives considered

* **Keep `|` as the marker and write `/table` without a caret position.** The caret would land
  after the whole table, and the first thing the user wants to type — the header — is the first
  cell.
* **Escape the marker (`\|`).** An escape inside a table's own syntax is a second thing to read
  and a second thing to get wrong; the marker is internal to the code and can simply be a
  character no Org text contains by accident.
* **Make `/图片` open a dialog that asks for a file and a label.** A label is what the file is
  already called, and the store writes it that way (`ADR-0080`).
* **A toolbar button for pictures instead of a command.** The button exists in spirit (paste),
  and the keyboard path is the reason the command list exists.
* **Offer `/图片` in the capture box now, with its own hidden input.** Two new controls in one
  footer for one gesture the box already has; deferred rather than half-done.
* **Treat `/图片` as a text insertion of `[[file:]]`.** A link to a file that does not exist is
  a broken attachment with extra steps.

## Compliance

* `apps/web/src/features/slash-commands/model/slash-menu.test.ts` — the document list offers
  `table`, `rule` and `image`; the table's insertion places the caret inside its first cell and
  keeps its own pipes (the regression the marker change exists for); `/rule` writes `-----`; the
  `image` command has no text, and applying it leaves the caret where the slash was; the Chinese
  labels (`表格`, `分割线`) find their commands and `图片` finds nothing in the capture box's list.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` — `/表格` in the capture box
  writes the same skeleton, in an entry.
* `apps/web/src/pages/NotePage.test.tsx` — choosing `/table` in the note editor writes the table
  with the caret in the first cell; choosing `/image` removes the fragment, and the file picked
  after it is stored and linked at that position.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): typing `/` in a note's editor opens a menu of twelve rows, including `/table 表格`,
  `/rule 分隔线` and `/image 图片`; choosing the table keeps the caret on the skeleton's first row
  and `|---+---|` is in the document; choosing `/image` opens the file chooser (`multiple`), and
  the file it is given lands where the slash was —
  `[[file:journal/attachments/ec4bd9b3-…-6710519030c6.png][shot.png]]` — with the picture drawn by
  the editor as soon as the caret leaves that line (`ADR-0044`).
* `pnpm verify` — the whole gate.
