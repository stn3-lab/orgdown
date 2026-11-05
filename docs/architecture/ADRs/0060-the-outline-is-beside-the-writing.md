# ADR-0060: The Outline Is Beside the Writing

* **Status**: Accepted, revised by `ADR-0306`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-outline/model/outline.ts`,
  `pages/NotePage.tsx`, `features/org-editor/ui/OrgEditor.tsx`); `F-OE-004`, `F-OE-003`;
  `ADR-0015` (anchors), `ADR-0044` (the editing surface), `ADR-0059` (the document's measure);
  `docs/design/obsidian-alignment.md` §6.3; R43 (Obsidian's Outline plugin: "lists the headings in
  the active note", and its entries are clickable)

## Context

The reading surface has had a table of contents since `F-OE-004`: a card above the body, shown once
a note has three headings, whose rows are the same anchors a reference uses. What was missing is
the copy of it a *writer* needs, and Obsidian's Outline core plugin states why (R43): it "lists the
headings in the active note", for the note you are working in.

Writing a long note is exactly when the shape of the document matters most, and it is the moment
the app stopped showing it: the outline was invisible while editing, so a writer scrolled to find
their own sections.

## Decision

### 1. The same tree, beside the writing

`NoteOutline` — the component the reading surface already draws — is rendered again in the note
page's editing branch, as a second column to the right of the document. It is not a second
component: the entries, the indentation, the current row and the click handler are the same shape,
and only what a click *means* differs.

The page becomes a row. The extra width (`--app-measure` + 14rem) is only claimed when there is an
aside, and the outline column is hidden below `xl`, so a note at a single measure of text is
centred exactly as it was, and the second column never squeezes the text below the measure the
reader chose (`ADR-0059`).

### 2. It follows the caret, by section

An outline entry gained the **line** its heading is written on, and two pure functions turn an
editor's caret into a section and back: `lineOfCaret` (an offset is a line) and `sectionAt` (the
last heading at or above that line — everything under a heading is that heading's section until the
next one starts).

The caret report the link picker already subscribes to (`F-OE-009`) carries the same information,
so the outline costs one more consumer of an existing report rather than a new channel. A line
above the first heading belongs to no section, which is what a document's opening paragraph is.

### 3. Choosing a section moves the caret, and nothing else

Clicking a row calls the editor's `replaceRange(lineStart, lineStart, '')` — an empty replacement at
the section's first character. The document is unchanged, the caret lands on the heading, and the
section mark follows.

`replaceRange` now also scrolls the caret into view (`EditorView.scrollIntoView(…, { y: 'center' })`).
Without it, "go to this heading" in a long note would move the caret somewhere off-screen and look
like nothing happened. The insertion callers — the link picker, a slash command, an inserted
template — are unaffected: their caret was already on screen, and scrolling to where it already is
does nothing.

### 4. Where it is not

The outline is drawn while writing, on screens wide enough for a second column. In the reading
view it stays where it was — above the body, inside the document column — because reading is when
the note is being taken in rather than shaped, and the reader's column is the measure they chose.

## Consequences

* A writer can see the shape of what they are writing, and can see which section they are in
  without scrolling to the heading.
* `F-OE-004`'s implementation note said "编辑态目录" was not done; it is now, and the remaining
  item in that row is the *folding* half of "folding with the document": the outline does not
  collapse when a subtree is folded, because folding lives in the editor's own state and the
  outline knows only the text.
* `OutlineEntry` gained a field, and the model gained three functions. All three are pure and
  tested, which is what makes "the caret is in this section" a fact rather than a DOM query.
* The page's outer container now depends on whether an aside is present. It is one expression, and
  its comment says why — the alternative (a fixed two-column layout) would have narrowed the text
  column for every note, including the ones with two headings.

## Alternatives considered

* **A fixed right column** (the layout Obsidian uses). Honest to the reference, and it costs the
  document column width on every screen and in every mode, including reading, which is the one
  place the measure matters most.
* **The outline above the editor**, where the reading surface puts it. It is already written, and
  it is the wrong place: above the text it scrolls away, which is the opposite of a map.
* **A floating panel** (like the link picker). It covers the text it is describing, and a map you
  have to summon is not a map.
* **Following the *scroll position* rather than the caret.** It sounds more natural and it is
  worse: the caret is where the next character goes, and the section you are editing is the one you
  care about.
* **A new caret-reporting channel just for the outline.** Two reports of one fact is how one of
  them ends up stale.

## Compliance

* `apps/web/src/features/note-outline/model/outline.test.ts` — entries carry their line; `sectionAt`
  finds the enclosing heading, including the nested case, and returns nothing above the first
  heading; `lineOfCaret` and `offsetOfLine` are inverses.
* `apps/web/src/pages/NotePage.test.tsx` — a note with three headings shows the outline beside the
  editor while writing; moving the caret into `** Detail` marks that row; clicking `Summary` puts
  the caret at offset 0 and leaves the document byte-for-byte unchanged.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`): the demo note's outline
  lists its five headings beside the editor, marks 「为什么有效」 when the caret is at the top,
  marks 「相关」 after that row is clicked, and moves the mark back when the caret returns.
* `pnpm verify` — the whole gate.
