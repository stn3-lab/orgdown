# ADR-0285: A Document Is One Surface, and Its Materials Stand Beside It

* **Status**: Accepted, **superseded in part**: §2's reading toggle and the
  reading-mode half of §3 (materials grouped by section beside the reading) are
  superseded by [ADR-0289](0289-one-face-for-a-document.md) — a document has one
  surface, so there is no mode to toggle and no reading to stand beside. §3's
  column itself is superseded by
  [ADR-0290](0290-a-reference-stands-beside-its-line.md): materials return beside
  the document, anchored to the line that quotes them, in the note's second
  column rather than grouped by section. §1 (one surface), §4 (the canvas
  by section), §5 (the citation) and §6 (the short window) stand.
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0061` (a reference is written in the text — unchanged; this
  record reads what that rule already makes true), `ADR-0132` (the board files
  its material — unchanged; this record adds a way of seeing the filing),
  `ADR-0272` (the journal reads forward — unchanged; the probes that write an
  entry now follow it)
* **Scope**: `apps/web/src/shared/components/layouts/DocumentSurface.tsx`,
  `apps/web/src/pages/NotePage.tsx`, `apps/web/src/pages/ClusterBoardPage.tsx`,
  `apps/web/src/features/note-references/`,
  `apps/web/src/features/clusters/components/ClusterCanvas.tsx`,
  `apps/web/src/features/clusters/components/MaterialInspector.tsx`,
  `apps/web/src/features/clusters/model/cluster-layout.ts`,
  `apps/web/src/features/agenda-reminders/components/ReminderNotice.tsx`,
  `scripts/include-surface-probe.mjs`, `scripts/include-level-probe.mjs`,
  `scripts/include-verbatim-probe.mjs`

## Context

The prototype draws a document as one object with three readings — the writing,
the annotations, the canvas — and puts what the document quotes beside the
reading. The product had three problems the prototype made visible:

* **Every reading built its own frame.** The note page carried a hand-built
  toolbar of thirteen icon actions, and the board carried a different one. Two
  surfaces for one object drifted in height, in spacing and in which actions
  existed where; opening a note and opening its board looked like two products.
* **The materials were at the end.** `referencesFrom` already knew every note,
  entry and picture the document points at, but the note listed them after the
  body, in index order — after the reader had finished, and in an order the text
  does not use. The prototype puts them beside the paragraph, grouped by the
  section that quotes them.
* **The canvas had one arrangement.** Cards were laid out in mention order, so a
  board whose text has sections could not be read as "what does each section lean
  on". And the inspector could open a material but not hand the reader its
  reference, which is the one thing a reader does with a material they are
  quoting.

## Decision

### 1. One document surface

`DocumentSurface` composes the frame every reading of a document uses: the
48px-class toolbar with the title, a meta line, the view switch and the actions;
the body below it, at page measure or full width. It is built from
`PageShell`/`PageToolbar`/`PageWithMargin`, so the height, the gutter and the
scrolling come from the shell rather than from the page (`docs/design-system.md`
§2). A page supplies the title, the meta, the views and the actions; it does not
supply a header.

### 2. One action, one menu

The note page's thirteen icon actions become three things: the reading toggle
visible in the bar, the export menu, and 更多文稿操作 — a menu that holds pinning,
the recording, versions, asking the agent, sharing, the list, and deleting. The
delete confirmation stays in the bar when it is open, because a confirmation is
not an action.

Nothing was removed. Every capability that had an icon has a row; what changed
is that the bar says what the page is for and the menu holds the rest.

### 3. The materials stand beside the reading

In reading mode the note shows a 288px margin (`--app-context-width`) of what it
quotes, grouped by the section the link is written in: 开头 for links above the
first heading, then each section in the order the note writes it, and 位置未知
for a reference whose line is gone. The group is computed with `sectionAt` from
the outline the page already reads, and the links are the existing
`documentHref` addresses.

Every material here is anchored, because that is what a reference is in this
workspace (`ADR-0061`): the link is written in the text. There is therefore no
「还没放进正文」 group of materials to show — the prototype's group exists for a
product that can hold material without mentioning it, and inventing one would be
drawing a promise the files do not keep.

The margin is hidden below `xl`, where the measure has no room for a second
column and a squeezed column would be worse than none.

### 4. Reading the canvas by section is a way of looking

按章节排列 lays the cards out in one column per section of the board's text, in
reading order, with anything not filed into a section in a last lane. The board
and its output keep the first column, because that is where the reading starts.

The arrangement is **computed from the text every time it is asked for**. It is
never written to the layout file: a position is a place a person chose, and a
lane is a reading of what the file already says. Dragging a card takes the
arrangement back to free, because moving one card is the hand saying where things
go.

### 5. The inspector hands over the citation

A selected note or entry in the canvas inspector offers 复制引文, which writes
`noteReference`/`journalReference` — the address the text itself writes
(`orgdown://note/…`, `orgdown://journal/…`). The button is absent for a missing
document and for a picture, which have no reference in that form. 读原文 already
opens the material, so there is no second row for 打开.

### 6. The reminder step aside on a very short window

A window shorter than 420px is a phone with the keyboard up. The floating
reminder covered the only writing on screen, so it is hidden at that height. It
is not lost: it stays pending and speaks again on the agenda surface.

## Consequences

* One surface means one place to change the document bar; the note and the board
  cannot drift apart again without a test failing.
* The note page's bar is three controls instead of thirteen, and every former
  icon has a named row in 更多文稿操作.
* The materials margin is read from the same index the note already reads; it
  costs no new request and no new model.
* The lane arrangement costs one `placeLanes` pass per render of the toggle, and
  loses nothing when the user leaves the page.
* Copying a citation needs the clipboard, which the desktop host grants; in a
  browser without it the click does nothing and the label does not change.
* The short-window rule is a height media query on the notice, not a change to
  what is due: an agenda item still exists whether or not there is room to say so.

## Alternatives considered

* **Per-paragraph anchors in the margin.** The prototype draws a material next to
  the paragraph that quotes it. The product has the line, not an anchor, and a
  margin that guessed a paragraph from a line would be reading the document
  again to say something the file does not say.
* **A separate materials page.** It would be a fourth reading beside 正文/批注/画布
  for content the reader wants while reading, not instead of it.
* **Persisting the lane arrangement.** Writing it down would turn a reading of
  the text into a place, and the two would then disagree the moment the text
  gained a section.
* **Keeping the thirteen icons and adding a menu.** Two ways to reach the same
  actions is the drift this record exists to stop.
* **Copying a Markdown link with the material's label.** The reference the text
  writes is what the application resolves and what a person can retype; a
  formatted link would only be right on surfaces that render Markdown.
* **Copying a citation for a picture.** A picture is referenced by `[[file:…]]`,
  which the canvas already opens; a `noteReference` to it would be an address
  nothing resolves.

## Compliance

* `NotePage.test.tsx` pins the overflow's rows (`menuitem`, `menuitemradio` for
  the pin). Its materials-margin assertions went with the reading mode
  (`ADR-0289`); the column that replaces them will pin its own geometry.
* `ClusterBoardPage.test.tsx` asserts the arrangement toggle's pressed state, the
  lane for material above the first heading, that turning it off returns to the
  free arrangement, and that 复制引文 writes `orgdown://note/资料`.
* `MaterialsPane.test.tsx` pins the grouping rule and the empty case;
  `cluster-layout.test.ts` pins `placeLanes` and `laneColumnX`.
* The probes for this phase are green: `document-tabs`, `cluster-workbench`,
  `board-picture`, `short-window` (320×420 and 320×300), `editor-keys`,
  `note-alias`, `include-surface`, `include-level`, `include-indent`,
  `include-verbatim`, `include-binary`.
* Three include probes had gone stale against earlier decisions rather than this
  one, and were repaired rather than silenced: the composer's label is 写点什么;
  the stream reads forward (`ADR-0272`), so the entry a probe just wrote is the
  last one; and a hover that scrolls its card into view in the same gesture never
  rests long enough for the preview's 260 ms delay, so the pointer is settled
  first.
