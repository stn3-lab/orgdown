# ADR-0083: A Note Is Reached by Its Name

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/quick-switcher/**`, `features/commands/{model/command.ts,
  CommandProvider.tsx}`, `shared/lib/text/title-match.ts`,
  `features/link-completion/model/link-completion.ts`, `pages/NotePage.tsx`,
  `features/org-editor/ui/OrgEditor.tsx`, `app/AppRouter.tsx`); `F-OE-005` US-OE-005.6,
  AC-OE-005.5; `ADR-0020` (a file's time comes from the carrier), `ADR-0002` (the files are the
  truth), `ADR-0062` (a palette that cannot be opened from the document), `ADR-0004` §3 (a
  draft and a file that disagree), `ADR-0080` (which surface accepts what); `docs/design-system.md`
  §7; R43/R52 (a list of places is a place)

## Context

`F-OE-005` US-OE-005.6 asks for what every editor has: one chord that finds a document by name
and opens it. The application had two lists and neither was that one — the command palette
(`F-OE-002`) lists *what the program can do*, and the notes page lists the notes with filters,
which is a page to walk to rather than a name to type.

Three things had to be decided before it could be built, and one of them was not obvious until it
was.

**The chord has to work while writing.** The listener in `CommandProvider` gives the editor every
key while the caret is in it — right for folding and undo, wrong for "take me to the note I
meant", which is a thing a writer does *while* writing. The palette had already been given an
exception, as a comparison against its id inside the listener (`ADR-0062`).

**What a match is has to be one idea.** The `[[` link picker already ranks titles for exactly
this question, and a note that the picker offers for `间隔` while the switcher refuses it would be
two answers to "what did I type".

**The notes cost something to list.** Every note is a file, and the file has to be read to know
its title.

## Decision

### 1. The rank is shared, and it is not fuzzy

The picker's rule moves into `shared/lib/text/title-match.ts` as `titleRank`, and both surfaces
call it: **the start of a title**, then the start of the slug, then a match anywhere in the title,
then anywhere in the slug — case-insensitive, substring.

Subsequence ("fuzzy") matching was considered and rejected: for titles written in Chinese it
mostly matches the user's fingers, and a list of every note whose characters happen to appear in
order is a list nobody finishes reading. `AC-OE-005.5`'s "实时、模糊搜索并过滤" is met by
real-time filtering; the ADR says which matching rule that means.

The switcher adds **recency** as the tie-break and as the default order, from the file's own
time (`ADR-0020`): opening the switcher and pressing Enter goes to the note you were working on.
No new store is introduced for it, and a note whose carrier cannot date it goes last rather than
first.

### 2. The list is read when the switcher opens

`AppRouter` loads the notes lazily, on the command's `run`, not when the application mounts: a
list of notes costs a read per file, and every page would otherwise pay it for a list most visits
never ask for. The switcher says 「正在读取笔记…」 while that is happening, and 「没有匹配的笔记。」
when a query finds nothing.

### 3. "Reachable while writing" is a property of the command

`Command` gains `inEditor`, and the listener stops knowing any command by name: the palette
declares it (`ADR-0062`'s exception, now stated where the command is), and the switcher declares
it. A feature added later says the same thing in the same place.

### 4. Two bugs the switcher exposed, fixed here

Building the switcher meant following a note with the keyboard from inside another note, and
that path was broken in three connected ways. They are one story — *the page and the editor must
agree about which document a text belongs to, and about which changes are the user's* — so they
are recorded here rather than as three unrelated repairs:

* **A draft did not know which note it was a draft of.** Leaving a note saves the draft on blur;
  the page then kept that text as "the body", so the note being opened was drawn with the text of
  the note being left — and the next save wrote it into the opened note's file. The draft is now
  `{ slug, body }`, and text that belongs to another note cannot shadow the one on screen.
* **Adopting a replacement was reported as an edit.** When the page hands the editor a new
  document (another note, or the file's version after a conflict), `OrgEditor` dispatches that
  change; the listener called `onChange`, so the page stored the new text as a *draft* — which
  then shadowed the file. The dispatch is now marked, and a replacement the parent made is not
  the user typing.
* **「改用磁盘上的版本」 saved the draft it was discarding.** The button is in the conflict
  banner (`ADR-0004` §3); clicking it blurred the editor, whose blur-save wrote the draft over
  the file the user had just asked to take. The button refuses the blur (`onMouseDown`
  `preventDefault`), which is the same trick the link and slash menus use to keep the caret where
  it is.

## Consequences

* `AC-OE-005.5`'s first bullet is met for documents: a chord opens a floating list, typing filters
  it, `↑`/`↓` and Enter choose, and the note opens from wherever the reader was — including from
  inside another note's editor.
* The rest of that acceptance criterion is **not** met, and is named rather than implied: there
  are no open documents to switch between, no recently-closed list, and one workspace, because
  tabs and multiple workspaces (`US-OE-005.1`/`.3`) do not exist yet. When they do, they join this
  list; the switcher does not need a second design.
* Two matching surfaces now share one rule, so the picker and the switcher cannot drift.
* The three repairs make navigation between notes safe in every path that uses it (the switcher,
  a backlink, a mention), which is a property no single feature owned before.

## Alternatives considered

* **Register a command per note**, so the palette finds them. The palette would fill with the
  workspace's notes, its registry is a React-visible list of *commands*, and a switcher's rows
  want a different order (recency) from a palette's (registration).
* **A second page (`/search`)**. A page is a place to walk to; the point of a switcher is not
  walking.
* **Keep the notes list loaded at startup** so the switcher opens instantly. It makes every page
  pay a read per file for a feature most visits do not use.
* **Persist a "recently opened" list** in the workspace settings. The files already say when they
  were written (`ADR-0020`), and a store the files can rebuild is a store that can disagree with
  them (`ADR-0002`).
* **Fuzzy subsequence matching.** See §1.
* **Fix only the draft bug** and leave the adopt/onChange report alone. Then the page would still
  store the text it was just handed as a draft, and the next note would still be drawn from the
  previous one.

## Compliance

* `apps/web/src/shared/lib/text/title-match.test.ts` — each band of the rank, case-insensitivity,
  and the refusal to match characters that are merely present in order.
* `apps/web/src/features/quick-switcher/model/quick-switcher.test.ts` — recency is the default
  order and the tie-break, a note with no time goes last, a query narrows to its matches, and the
  list is capped.
* `apps/web/src/features/quick-switcher/components/QuickSwitcher.test.tsx` — the rows it was
  given, filtering as the user types, Enter and a click choosing, the arrow keys walking, and the
  two honest empty states (still reading, nothing matched).
* `apps/web/src/app/App.seed.test.tsx` — with the demo workspace loaded: `Cmd+P` **from inside a
  note's editor** opens the switcher, typing a title and pressing Enter lands on that note's
  address, and the editor draws that note's text.
* `apps/web/src/pages/NotePage.test.tsx` — a draft typed into one note does not follow the reader
  to the next one, and the note that is opened is not written over with the text of the note that
  was left; taking the disk's version after an external change leaves the file exactly as the
  disk had it.
* `apps/web/src/features/link-completion/**` — the picker's behaviour is unchanged by the
  extraction, which is what the existing tests assert.
* Measured in the running application with a probe (`docs/guides/ui-probes.md`, the `demo`
  dataset): `Cmd+P` opens the switcher over whatever page is showing, its rows are the demo's
  notes ordered by recency, typing filters them, and Enter lands on `/notes/周回顾` with that
  note's text in the editor.
* `pnpm verify` — the whole gate.
