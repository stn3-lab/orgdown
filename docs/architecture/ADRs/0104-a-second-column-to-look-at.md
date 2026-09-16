# ADR-0104: A Second Column to Look At

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`pages/NotePage.tsx`); `F-OE-005` US2 (the first slice), `F-CI-003` US3.4
  (the picker it reuses); `ADR-0089` (a tab is a note), `ADR-0056` (the hover preview),
  `ADR-0059` (the measure), `ADR-0060` (the outline is beside the writing)

## Context

`F-OE-005` US2 asks for more than one note at a time. Tabs arrived (`ADR-0089`) — many documents
open, one *visible* — and that is the right answer for switching. It is not an answer for the
other thing people do: **look at one note while writing another**. An earlier draft, the note this
one is answering, a reference the sentence depends on: a writer wants it on screen, not a `Cmd+Z`
away.

The hover preview (`ADR-0056`) is a glance, and a glance is not a place.

## Decision

### 1. A pane, opened from the same picker, and read-only

`note.openBeside` — 「在右栏打开别的笔记…」 — opens the note picker (`ADR-0099`: one picker, two
verbs), and the chosen note appears beside the document as an `<aside aria-label="右栏">` with its
title, the reading surface, and one button to put it away.

It is **read-only on purpose**. Two editable documents on one page would be two autosaves, two
carets and two undo histories competing for the same keyboard, and none of those questions has an
answer that is obviously right. What the pane is *for* — looking at something while writing — is
answered without any of them, and the second editor is named below as the next step with the
decisions it needs.

### 2. One second column at a time

Opening the pane **puts the outline away** for as long as it is open, and the page's maximum width
grows by the pane's own width (24rem) — never by taking anything from the text: the document keeps
its measure exactly (`ADR-0059`, `ADR-0060`, and the rule that the second column is never paid for
by the third paragraph). At the breakpoint the outline uses (`xl`) a measure, a 24rem pane and the
margins fit; below it the pane is not drawn at all, exactly as the outline is not.

### 3. It is the reading surface, not a preview

The pane renders the same `OrgText` the reading view and the journal cards use, so an attachment, a
table, a checkbox or a link behaves there the way it does anywhere else, and links open the note
they point at (which replaces the page, tabs being what they are).

## Consequences

* Writing with a reference beside you works, and the page says which note it is holding and how to
  let it go. The outline is not lost: closing the pane brings it back.
* Nothing is stored: the pane is page state, so reopening the note does not reopen the pane — which
  is deliberate for a first version, and named below.
* **Still open, and named**: editing in both panes (which needs answers for undo, blur-save and
  which pane the outline follows), the pane surviving a reload (`?side=<slug>` in the address,
  which would also mean the page's `?section=` writes stop replacing the whole query), more than
  two panes, and dragging a **tab** to the side to open it there.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Two editors.** The whole point of the split, and the source of every hard question this ADR
  defers: which pane owns `Cmd+Z`, what a blur saves, which caret the outline and the activity log
  follow.
* **Keep the outline and add a third column.** Three columns at 1280px is one measure plus 208px
  plus 384px plus gaps: something has to give, and what gives in every other layout decision here
  is never the text.
* **A modal or a drawer over the note.** A reference you have to close to keep writing is a
  reference you stop using.
* **The hover preview, made sticky.** `ADR-0056`'s preview answers "what is behind this link" from
  a link; the pane answers "what am I writing next to", which is true before any link exists.
* **An iframe or a second window.** A second window is a second application to the user, and an
  iframe would be a note rendered by something that is not this application.
* **Remembering the pane per note.** Real, and it needs a place to live — the address, a workspace
  setting, or the note itself (which would put the reader's reading position in the file, the line
  `ADR-0002` draws).

## Compliance

* `apps/web/src/pages/NotePage.test.tsx` — the command opens the picker, the chosen note appears in
  the 右栏 landmark with its own text, the pane holds no editor (the reading surface has no
  「笔记正文」), and closing it removes the landmark.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset): with
  「开始之前」 being written, the command opened the picker, 「间隔重复」 appeared in the pane with
  its table, checkboxes and code rendered, the editor was still there, and the close button
  removed the pane. Screenshot of the three-column state.
* `pnpm verify` — the whole gate.
