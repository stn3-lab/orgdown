# ADR-0045: A Widget Is a View of the File

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{live-preview,media-host}.ts`,
  `features/org-editor/ui/{checkbox-widget,media-widget,OrgEditor}.tsx`,
  `widgets/journal-stream`, `pages/NotePage`); `F-TPM-001`, `F-CI-002`;
  `ADR-0002`, `ADR-0010`, `ADR-0044`; proposal: `docs/design/obsidian-alignment.md`

## Context

`ADR-0044` made the editing surface draw writing instead of markup: markers and
delimiters hide themselves, and the syntax of an element returns while the caret
is inside it. Everything it hid was punctuation.

Two things in a note are not punctuation. A task line's `[ ]` is a *control*, and
a link to a screenshot is the *screenshot*. Obsidian draws both; the reading
surface here has drawn both for a while (`F-TPM-001`, `F-CI-002`). The editor was
the surface that did not, which made it the one place where a task was three
characters and a picture was a UUID.

CodeMirror calls these widgets (`WidgetType`), and the survey that produced
`ADR-0044` noted the same thing about them that it noted about decorations
generally: they are a *view*. The hazard is obvious once said out loud — every
widget is a place where the screen and the file differ, and the file is the
source of truth (`ADR-0002`).

## Decision

### 1. A checkbox is a control, and ticking it is an edit

`[ ]`, `[-]` and `[X]` are drawn as one checkbox, with Org's own three states
(indeterminate for `[-]`). Ticking it dispatches a change through
`toggleCheckboxOnLine`, the helper the reading surface already uses, so both
surfaces mean the same thing by "done".

The control stops the default action of `mousedown`, because pressing it must not
take the caret out of the text: a blur would read as "the user left the field"
and save the entry out from under them (`ADR-0044` §6).

### 2. The editor never reads the workspace; the host draws the attachment

`AttachmentMedia` resolves a workspace file to an object URL, and it does that
through the application's providers. A CodeMirror widget is a bare DOM node
outside React's tree.

So the widget draws nothing. It creates an element, hands it to a `MediaHost`,
and the editor — which *is* inside React — portals the host's own renderer into
it (`media-host.ts`, `media-widget.ts`). The component is the same one the
reading surface uses, with the same transcript and the same transcribe action, so
the two surfaces cannot drift into two ideas of what a recording looks like.

### 3. A host that cannot draw shows the name, never a hole

`renderAttachment` is optional. Without it a media link is drawn as its label —
the written description, or the file's name. A widget that rendered nothing would
be the editor quietly losing the user's attachment.

### 4. One rule for every element: the caret's element shows its source

This ADR settles an edge the previous one left open. The overlap test is
*inclusive* at both ends, and the elements are:

* an emphasis, a link, a code span — the span itself;
* a heading — the line, because a heading *is* the line;
* a task line — the line, so its `[ ]` shows while that line is the one being
  edited and is a control otherwise.

Two rules would have been a thing to remember rather than a thing to see.
Strict-at-both-ends was tried and reverted for a concrete reason: someone who
inserts a heading (`/h2` → `** `) watched its markers vanish under the caret,
because the caret sat exactly at the element's end.

### 5. The document is what the tests assert

`textContent` is no longer the document in live mode — a drawn link has no
brackets, and a drawn checkbox has no `[ ]`. Every test that cares about the text
reads `view.state.doc`; only tests about the view read the DOM.

## Consequences

* A note with a screenshot and a task list now reads, while being edited, the way
  it will be read: the picture is there, the box can be ticked.
* `PreviewSpan` became a union (`hide`, `label`, `media`, `checkbox`) so that a
  caller which forgets a case fails to compile instead of drawing nothing.
* The editor grew a React bridge it did not have. It is deliberately tiny: a
  map of nodes that are on screen right now, and a subscription.
* Tables and `#+BEGIN_SRC` / `#+BEGIN_QUOTE` are still source. They are the
  remaining `L2` items in `docs/design/obsidian-alignment.md`, and tables are
  where the document renderer (`S2` in `docs/design/org-markup-rendering.md`)
  becomes worth building.

## Alternatives considered

* **Draw the image inside the widget**, resolving the blob there. Rejected: that
  is a second renderer for attachments, and the second one always drifts.
* **Keep `[ ]` as text and toggle it with a click on the text.** Rejected: it is
  what the editor did, and it is exactly the gap this record closes.
* **Always draw the checkbox, even on the caret's line** (closer to Obsidian).
  Rejected for now: with an atomic replaced range the marker would become
  unreachable in live mode, and `[-]` could then only be typed in source mode.
  The current rule keeps the file editable where the user is looking.
* **Strict overlap at boundaries.** Rejected for the reason in §4.

## Compliance

* `apps/web/src/features/org-editor/model/live-preview.test.ts` — the union; a
  checkbox for each of the three states; an attachment offered as media; a file
  the application cannot draw offered as a name.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — ticking writes
  `[X]` into the document and nothing else on the line moves; the host's own
  renderer is portalled into the widget's element; with no renderer the name is
  shown; the line being edited shows its source.
* `apps/web/src/pages/NotesPage.test.tsx` — a note with an attachment and a task
  still reads as a document, and the checkbox in the reading surface still edits
  the file.
