# ADR-0024: A Task's State Is a Keyword the Document Declared

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/keywords.ts`, `org/tasks.ts`), `apps/web` (`features/task-views`), `F-TPM-001`, `F-TPM-003`

## Context

`F-TPM-003` asks for a board whose columns are task states — "待办 / 进行中 /
已完成" — and `F-TPM-001` AC4 asks for states "such as TODO, DOING, DONE". Both
sound like a fixed vocabulary, and neither is:

* Org has no built-in states. A document **declares** them
  (`#+TODO: TODO DOING | DONE`), and a word that was never declared is not a
  keyword at all. Writing `DOING` into a file that never declared it produces a
  headline Emacs does not show as a task and OrgDown itself would stop counting
  — the state would disappear rather than change.
* OrgDown writes two kinds of task, and they have different vocabularies: a
  checkbox already carries three marks (`[ ]`, `[-]`, `[x]`), while a headline
  carries whatever the document declared.

## Decision

### 1. The document is asked, and Org's own pair is the default

`readTodoKeywords(text)` reads the first `#+TODO:` / `#+SEQ_TODO:` /
`#+TYP_TODO:` line: the keywords before `|` are open states in order, the ones
after it are done states. Fast-access keys are stripped (`WAIT(w@/!)` declares
`WAIT`). A document that declares nothing gets `TODO | DONE`, so an ordinary
Inbox entry is a task without anybody configuring anything.

The reader and the writer read the **same text**: an entry's content, a note's
body. A declaration one half of the application can see and the other cannot
would let a task be counted as open by the list and written as something else by
the board.

### 2. Three states, two spellings

| State | Checkbox | Headline |
| :--- | :--- | :--- |
| 待办 | `[ ]` | the document's **first** open keyword (`TODO`) |
| 进行中 | `[-]` | the document's **second** open keyword (`DOING`, if declared) |
| 已完成 | `[x]` | the document's **first** done keyword (`DONE`) |

`[-]` is Org's own "started", which is what a checkbox means when some of its
steps are done; the second open keyword is what a headline means when a document
declares one after the first. A document with `TODO NEXT WAITING | DONE` gets
`NEXT` for "in progress" — the order the user wrote is the order that says which
state follows which.

### 3. Writing a state changes one word, and never invents a keyword

`setTaskState(content, lineIndex, state)` changes the checkbox character or the
headline keyword and leaves every other byte alone — the same discipline as the
toggles, and the same undoable write path.

When a document **cannot** express the state — a headline asked to be in
progress in a file that never declared a second open keyword — the text is
returned unchanged and the interface says why, quoting the line that would make
it possible. Adding the declaration on the user's behalf was rejected: it edits
a file the user did not ask us to reconfigure, and it does it invisibly.

### 4. The board is a layout of the list that is already open

The board shows the same tasks as the open smart list, arranged by state; the
choice of layout is stored with the workspace (`tasksLayout`), like the note
list's. Dragging a card is one way to say where it goes and the card's menu is
another, so a state can be changed with the keyboard, on a touch screen and by a
screen reader.

## Consequences

* **Not every card can reach every column**, and the board says so instead of
  pretending. This is the honest reading of Org: a state is a word the file
  knows, and a file that never declared "in progress" does not have one.
* A workspace can hold documents with different vocabularies; each task is
  written in its own document's words.
* `toggleTaskKeyword` now finishes a `DOING` task rather than ignoring the
  click, because it reads the same declaration.
* ~~The editor's syntax highlighting still knows only `TODO`/`DONE`.~~ **Done
  later**: the highlighter is given the document's own set
  (`features/org-editor/model/highlight.ts` reads `readTodoKeywords` once per
  document), so a file that declares `NEXT` has `NEXT` painted — the same
  disagreement with the file this record is about, in the one place a state is
  also *visible*.
* ~~No `CLOSED:` timestamp is written when a task is finished.~~ **Done later**
  (`ADR-0041`): finishing a headline writes `CLOSED:`, re-opening removes it, a
  checkbox never gets one, and a task that repeats is rescheduled rather than
  closed — so nothing is stamped that did not actually finish.
* **The declaration is editable from the interface** (`F-TPM-001`), and that
  turned out to need three decisions rather than a text field:
  `setTodoKeywords` **replaces the line where it is and keeps the spelling**
  (`#+SEQ_TODO:` means the same thing to Org, and rewriting the word would be this
  product editing somebody's file to say what it already said); a set that could
  not be read back — no open keyword, a keyword with a space, a repeat — is
  refused rather than written and discovered later; and the dialog **counts the
  headings whose keyword it is about to stop declaring** before writing, because
  those headings stop being tasks and the words stay on them. The order is shown
  as an order, because it is one: first open keyword is "not started", second is
  "in progress", anything after is parked.
* Nothing about the keywords is stored outside the files (`ADR-0002`): the
  declaration is the storage.

## Alternatives considered

* **Write `DOING` whether or not the document declared it.** One line of code,
  and it silently produces tasks that Emacs does not see and OrgDown stops
  counting. Rejected: the feature would corrupt the thing it exists to show.
* **Add the declaration when it is missing.** Convenient, and invisible: the
  board would rewrite a header in a file the user was not looking at, and a
  hand-written file would come back with a line the user never wrote.
* **Keep the state beside the file** (in `.orgdown/`, like My Day). It would
  make every state reachable, and it would put a task's truth outside the
  document that holds the task — the one thing `ADR-0002` forbids.
* **A two-column board** (待办 / 已完成). Flatter and always writable, and it
  throws away the state the PRD asks for, which is the column a board is for.

## Compliance

* `packages/orgdown-core/src/org/keywords.ts` — `readTodoKeywords`,
  `keywordState`, `stateOfKeyword`, `keywordForState`.
* `packages/orgdown-core/src/org/tasks.ts` — `extractTasks` (keywords, `state`,
  `keyword`), `setTaskState`, `toggleTaskKeyword`.
* `packages/orgdown-core/src/org/edit.ts` — `setCheckboxStateOnLine`.
* `packages/orgdown-core/src/notes/file.ts` — `setNoteTaskState`, and the keyword
  set read from the body for both writers.
* `apps/web/src/features/task-views/model/board.ts` — `boardItemsFor`,
  `boardColumns`; `components/TaskBoard.tsx` — the columns, the drag and the
  menu; `pages/TasksPage.tsx` — the layout switch and the move handler.
