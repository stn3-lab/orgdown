# ADR-0290: A Reference Stands Beside the Line That Quotes It

* **Status**: Accepted, revised by ADR-0303, ADR-0304, ADR-0306 and ADR-0307
* **Date**: 2026-10-31
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: `ADR-0285` §3 (the materials margin grouped by section beside the
  reading; the margin itself returns by line, not by section)
* **Revises**: `ADR-0061` (a reference is written in the text — unchanged; this
  record reads the line it makes available), `ADR-0262` (the note's readings —
  reduced from three to two), `ADR-0289` (one editing surface — a link still
  leads somewhere, now also from the column)
* **Scope**: `apps/web/src/features/note-references/`,
  `apps/web/src/features/clusters/components/AnnotationWorkspace.tsx` (deleted),
  `apps/web/src/features/clusters/components/AnnotationRail.tsx` (deleted),
  `apps/web/src/features/clusters/components/NoteViewSwitch.tsx`,
  `apps/web/src/features/clusters/components/MaterialInspector.tsx`,
  `apps/web/src/features/note-outline/components/OutlinePane.tsx`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/pages/NoteSurfacePage.tsx`,
  `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/pages/ClusterBoardPage.tsx`

## Context

A note could be read three ways: 正文, 引用 and 画布. The middle one was not a
reading of anything — it drew the same note in the same writing surface and put
the references in a column beside it. Three views meant three addresses, three
ways to remember where a link had opened, and a tab whose name said 引用 while
the note was still the subject.

The column itself was also in the wrong place. It grouped references by the
**section** their link was written in, so in a long section a reader still had
to scan a list to find which sentence a citation belonged to. A reference is a
link written on one line (`ADR-0061`); the index already knows that line. A
citation is understood beside the sentence it supports, which is how a printed
page puts it, and which is the one thing a grouped list cannot do.

The footnote list at the foot of the page had the same problem from the other
end: every reference was equally far from every sentence.

## Decision

### 1. A note has two readings

`NoteView` is `'document' | 'canvas'`. 正文 carries the references; 画布 arranges
the same material spatially. `?view=annotations` from an older link redirects to
正文, keeping the rest of the query string, so a link that named a section still
names it. `AnnotationWorkspace` and `AnnotationRail` are deleted; the canvas's
「在引用里定位」 becomes 「在正文里定位」 and opens the body at the section that
names the material.

The reference source does not change: `journalRepository.referencesFrom('note',
slug)` still answers what the note points at, and nothing is stored for the
column.

### 2. A material group is drawn on the paragraph that quotes it

`layoutMaterialGroups` is the whole placement rule, and it is a pure function:

* references are grouped by the paragraph that contains their line;
* a group's top is the paragraph's first line;
* when two groups would overlap, the lower one is pushed to the previous group's
  bottom plus 8px;
* a group that would be pushed more than 28px from its paragraph is **not drawn
  there** — it is counted under 更多. One crowded group must not shove the rest
  of the margin off their paragraphs;
* references above or below the window (one window's height of overscan) are
  counted at 上方 / 下方, and the nearest one on each side is the button that
  goes there;
* the group containing the caret paragraph is marked as being read; when that
  paragraph has no material, nothing is marked.

The active group is not the group nearest the viewport's middle. A viewport has
a geometric centre whether or not the text has a relation there. The caret is
the live line, so only the caret can claim that a paragraph owns the material
beside it.

Only what is near the window is placed. A long note is not measured from end to
end, and a reference three screens away is a count, not a card pretending to be
next to a line that is not on screen.

A reference whose line is `null`, negative or past the last line is listed under
**位置未知** (`ADR-0285`'s wording, not a new category) and is never guessed onto
a nearby sentence. Rows there still open the document they name.

### 3. The measure comes from the editor

The rail does not parse the document or read CodeMirror's internals. It asks the
surface that owns the text: `lineTop(line)` answers the line's offset, and the
host adds where that surface begins on the page. When the answer is `null` — no
layout, a line the document does not have — the rail does not place it.

Positions are measured again on a page scroll, on a resize of the rail or the
editor, when the document changes, and when fonts finish loading, all coalesced
into one animation frame. Cards animate to new places when the reference list
changes but **not while the page is scrolling**: a transition on a scroll makes
the rail lag behind the text it is meant to sit beside.

### 4. Following a card moves the page, once

Clicking a card brings the line to the middle of the page with a smooth
`scrollTo`, then marks it. The editor is asked to reveal the line **without**
choosing a scroll of its own (`revealLine(line, { scroll: false })`), because two
scrolls racing for one view land nobody where they asked to go.
`prefers-reduced-motion` gets the jump, with the editor's own reveal.

While the note has unsaved text, the index describes the saved file. Cards then
say **按上次保存** and do not lead anywhere: a card that pointed at the wrong
sentence would be worse than one that says which version it knows. Opening the
document the reference names is unaffected, because that address does not depend
on a line.

### 5. The margin is material only

The second column is 288px and stops below `xl`. It holds material and nothing
else. The outline is navigation, not document geometry (`ADR-0306`): its resting
rail stands in the page gutter and its expanded tree is a temporary layer over
the paper. Neither state enters the reading column or the material margin.

The note a link opened (`?side=`) still takes the column instead of the outline
and the references (`ADR-0059`, `ADR-0172`): a page has one second column, and
the document keeps its measure either way.

The inbound list is unchanged and stays at the foot of the document: 被引用 is a
fact about the whole note, not about one sentence.

## Consequences

* A citation is read where it was written. In a long section the reader no
  longer matches a card to a sentence by eye, and a group that had to move too
  far says so instead of pointing at the wrong paragraph.
* The active mark follows the caret. Moving into a paragraph with no material
  leaves the margin quiet instead of claiming the nearest card as context.
* References that are off screen are counts. The rail is not a second scrollbar,
  and a note with forty citations does not draw forty cards.
* The line numbers come from the file, so the rail is exact after a save and
  explicitly approximate while typing. That trade is the price of not
  re-indexing on every keystroke.
* Material cards have fixed heights by whether they carry a quotation. A very
  long title is truncated. The whole label is still one click away: the arrow
  opens the document.
* 引用 is gone as a reading. A tab or a bookmark that named it now opens 正文;
  the canvas keeps its own address and its own inspector, which locates in the
  body rather than in a column that no longer exists.
* The material margin is hidden on windows without room for it. The outline
  remains available without turning the document into a narrower column.
* Without a measured window — the first layout pass, or an environment with no
  layout — the rail names the references as a list rather than showing an empty
  column. The list is replaced by placed cards on the first measurement.

## Alternatives considered

* **Keep 引用 as a view, but anchor its cards to lines.** The view would still be
  a second reading of one document, and the address would still be a place the
  reader had to remember. The column belongs beside the body.
* **Scroll the rail with the document.** A rail with its own scroll position is a
  second place to be lost in, and it still cannot keep a card beside a line that
  has scrolled past its window.
* **Draw every reference, however far away.** Laying out a long note end to end
  is expensive and inaccurate: the editor only knows the lines it has measured.
  Counts at the edges are honest about what is not on screen.
* **A second CodeMirror view for measuring.** Two views of one text is a second
  truth about layout. `lineTop` already answers from the view being written in.
* **Let the editor scroll and skip the page animation.** It was the first
  version, and it is a jump: the reader has to find the line the card just named.
  The page owns the animation; the editor draws the mark.
* **Re-index references on every keystroke.** The index is a scan of the
  workspace, and a line number that changes under the cursor is not worth the
  cost. Saving is the moment the rail becomes exact.

## Compliance

* `reference-rail.test.ts` pins the arithmetic: a group on its paragraph, the
  8px push, a group with room left alone, 更多 when the push passes 28px, the
  counts and nearest items above and below, and the empty case. It deliberately
  has no viewport-middle active result.
* `ReferenceRail.test.tsx` pins the surface: groups at measured tops, the header
  count, a group revealing its paragraph, a stale card not leading anywhere and
  saying so, the caret paragraph owning the only active mark, a paragraph with
  no material owning none, 上方 revealing the nearest line, 位置未知 listing an
  entry with no line and one past the end, and nothing drawn for no references.
* `reference-rail-probe.mjs` pins the browser relation at 1440px, 1180px and
  390px: the active group belongs to the caret paragraph, moving into a plain
  paragraph clears the mark, the wide margin and both sheets use the same rule,
  and no viewport scrolls sideways.
* `ADR-0307` removes the desktop group panel and its repeated paragraph
  heading; the phone sheet keeps both because it has no spatial connector.
* `NotePage.test.tsx` pins the page end to end: the references stand in the 引用
  column and their card opens the document; the view switch has 正文 and 画布 and
  no 引用.
* `NoteSurfacePage.test.tsx` pins the redirect: `?view=annotations&section=summary`
  opens the body and keeps `?section=summary`.
* `OutlinePane.test.tsx` pins the pane's two shapes, including the section variant
  folded to its header.
