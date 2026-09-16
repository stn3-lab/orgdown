# ADR-0116: The Insertion Menu Is Sections, and Never Vanishes Silently

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/slash-commands`,
  `widgets/journal-stream/JournalComposer.tsx`, `pages/NotePage.tsx`,
  `shared/hooks/use-dismiss-on-outside-pointer.ts`); `F-OE-015` (AC-OE-015.1, AC-OE-015.3);
  `ADR-0081` (the insertion menu), `ADR-0080` (attachments), `ADR-0054` (a keyboard path for
  everything)

## Context

`F-OE-015` has carried a short list of things the insertion menu still lacked, and reading that list
against the code shows four of them are not features but **faults**:

* **the menu vanished silently** when a fragment matched nothing: the reader typed `/zzz` and the
  menu they had just opened disappeared, with nothing on screen saying why. The component rendered
  only when it had rows, so "no such command" and "no menu" looked identical;
* **it stayed open** when the reader clicked somewhere else on the page — a menu anchored under the
  box, left covering the page they had moved to;
* **Escape meant two things**: with rows it put the menu away, and with no rows it fell through to
  the composer's own Escape, which **clears the draft**. A fragment that matched nothing therefore
  turned the most ordinary "never mind" key into a way to lose what you had written;
* **`/图片` existed only in documents.** The box takes a pasted screenshot, but a reader with only a
  keyboard had no way at all to attach a file to an entry — the menu was narrower than the clipboard
  (`ADR-0054`'s rule is that a gesture has a keyboard path; here the pointer had a path the keyboard
  did not).

The fifth item on that list — grouping, and "recently used" — is a preference rather than a fault.

## Decision

### 1. The menu is drawn in sections

Commands carry a `group` (`task`, `list`, `block`, `document`) and the menu draws one labelled
section per group, in that fixed order, skipping any section the filter emptied. Four labels over a
flat list of up to eleven rows: a reader looking for a block can skip the task rows instead of
reading past them, and a filter shows exactly the sections that survived it.

The keyboard's `activeIndex` still indexes the **flat** filtered list — the same list the host
already navigates — and the menu computes each row's flat index while drawing, so there is one count
of the commands rather than two that can disagree.

### 2. Shown and owning-keys are different questions

The menu is **on screen whenever a fragment is**, and it owns the keys only when it has rows. That is
what makes the empty state possible without changing what Enter means: with `/zzz` typed, the menu
says 「没有这个命令。」 and Enter still submits the entry, exactly as it did before anybody typed a
slash. A menu that swallows Enter in order to say nothing has taken a key away to no purpose.

### 3. Nothing about the menu can lose a draft

Escape closes the menu whenever it is on screen — rows or hint — and always before the composer's own
Escape, which clears the draft. A press anywhere else closes it too, through
`useDismissOnOutsidePointer`: the same rule the overflow menu follows, in one place, with the
"inside" test left to the surface that knows which shape it drew.

### 4. `/图片` is offered by both writing surfaces

The capture box's menu now carries the same picture command a document's does: it removes its own
fragment, opens the same picker (the same `accept` list, the same file input, reset so the same
picture can be chosen twice), and the stored file's link lands exactly where the slash was — through
the same attachment store the paste path uses, so the file exists before the draft points at it
(`ADR-0080` §6).

## Consequences

* Four of `F-OE-015`'s named gaps are closed; what is left there is the AI insertion commands and
  "recently used", which are new capability rather than repair.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): typing `/`
  in the capture box shows 任务 (`/todo`, `/done`), 列表 (`/bullet`, `/number`) and 块 (`/quote`,
  `/code`, `/table`, `/rule`, **`/image`**); `/zzz` shows 「没有这个命令。」 and Escape closes it with
  the draft untouched; a click on the rail closes it; `/图片` empties the fragment, and choosing a
  file writes `[[file:journal/attachments/<id>.png][slash-shot.png]]` at the caret.
* **Still open, and named**: AI insertion commands (`/AI续写` and friends, `AC-OE-015.5`), a
  "recently used" section, and — from the same list — nothing else: the menu, its keys, its empty
  state and its dismissal are now what the acceptance criteria describe.

## Alternatives considered

* **Keep the menu appearing only when it has rows** and say nothing when a fragment matches nothing.
  It is what the code did, and it is indistinguishable from a broken menu — the reader cannot tell a
  typo from a bug.
* **Draw `没有这个命令` as a menu row** (selectable, with its own index). A row that does nothing when
  chosen is worse than a sentence: it looks like a command.
* **Sections with a heading per command kind taken from the command's own `keywords`.** Keywords are
  for *finding*, not for *sorting*: `task` and `任务` are two ways to type the same word, and a
  section built out of them would change as somebody edits the keyword list.
* **A "recently used" section in this change.** It needs a memory of what was used (a session fact
  like `ADR-0115`'s closed list), and the sections already answer "where do I find it" — worth doing
  with a real opinion about what "recent" means, not as an extra row while repairing four faults.
* **Put `/图片` in the composer only, leaving the document's list alone.** The document's version
  predates this change and is the path the tests already cover; one command, two surfaces, one
  implementation is the smaller rule to hold.

## Compliance

* `apps/web/src/features/slash-commands/model/slash-menu.test.ts` — the sections and their order, the
  document-only section for headings, a filter leaving one section, and a guard that every command
  has a section (a command with none would filter in and be drawn nowhere); `/图片` found in both
  lists.
* `apps/web/src/shared/hooks/use-dismiss-on-outside-pointer.test.tsx` — a press outside dismisses, a
  press inside does not, and nothing listens while it is closed.
* `apps/web/src/widgets/journal-stream/JournalComposer.test.tsx` — `/图片` opens the picker and the
  chosen file becomes a link at the caret; `/zzz` shows the hint and Enter still submits; Escape
  closes the hint and keeps the draft; a press elsewhere closes the menu.
* `apps/web/src/pages/NotePage.slash.test.tsx` — the same four, in the document editor (sections
  including 文档, the hint, Escape with the draft untouched, dismissal from outside).
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, and
  the menu screenshotted with its sections.
* `pnpm verify` — the whole gate.
