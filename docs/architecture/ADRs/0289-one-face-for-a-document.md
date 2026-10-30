# ADR-0289: A Document Has One Face, Whether It Is Read or Written

* **Status**: Accepted, amended by
  [ADR-0291](0291-an-entry-is-always-the-editor.md) (the journal now uses the
  same primitives, so an entry no longer chooses between two surfaces)
* **Date**: 2026-10-30
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0057` (one heading scale — unchanged; both surfaces now take
  their leading from it too), `ADR-0044` (live preview — the rule for what an
  element is is narrowed for markers; everything else stands), `ADR-0121` (the
  stream has no margin — unchanged)
* **Scope**: `apps/web/src/shared/components/OrgText.tsx`,
  `apps/web/src/shared/components/checkbox-geometry.ts`,
  `apps/web/src/shared/components/org-heading.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/features/org-editor/ui/checkbox-widget.ts`,
  `apps/web/src/features/org-editor/model/live-preview.ts`,
  `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `apps/web/src/features/org-editor/model/caret-action.ts`,
  `apps/web/src/pages/NotePage.tsx`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/widgets/journal-stream/JournalComposer.tsx`

## Context

Opening a note for writing made the page jump. The cause was not one mistake but
four independent ones, each small enough to look like a detail:

* the reading surface drew the body in the interface's sans face and in
  `text-text-soft`, while the editor drew it serif and in `text-text-primary`;
* a heading was 30.6px tall in the editor — the body's line box, whatever its
  size — and `1.529 × font-size` while read, so every heading changed height when
  the mode changed;
* a task's checkbox was a 14px box inside a 24px target on the reading side, and
  an unstyled `[ ]` on the writing side, so the line's first characters moved;
* a tag was a 12px chip with its own background in the stream, and
  `ORG_TOKEN_CLASSES.tag` everywhere else.

The same disagreement was behind the deeper question: a document and a record had
two renderings because there were two *modes*, and a mode is a place where two
drawings can drift. The journal carried the same shape — a static `OrgText` that
became an editor on click — so any record also moved when it was opened.

## Decision

### 1. The face belongs to the kind of text, not to the mode

`OrgText` takes `face="document"`: serif, primary ink — the editor's own face,
because a document is what the editor draws. The default face stays the
interface's, for summaries, list rows and previews, which are not documents.

A heading's leading comes from one constant (`ORG_HEADING_LEADING`) that both
`ORG_HEADING_CLASSES` and the editor's heading styles read, and every tag is
drawn by `ORG_TOKEN_CLASSES.tag`. There is no per-surface override of either.

### 2. One geometry for a checkbox

`checkbox-geometry.ts` holds the two class lists — a 14px box in a 24px target,
`align-middle`, pulled back by the same margin — and both the reading surface and
the editor's widget use them. The reading surface sets `indeterminate` for `[-]`,
which is a state of one control rather than a third kind of one.

### 3. A marker is the element, not the line

Live preview brought an item's `-` or a task's `[ ]` back whenever the caret was
anywhere on the line (`ADR-0044`). A line being written therefore could not keep
the shape it reads with. For these two markers the element is now the marker
itself: the source comes back when the caret covers the marker, and only then.
Emphasis, links, headings and values keep the line-wide rule — their syntax is
about the whole line, and revealing it in one place is what makes it readable
while it is edited.

### 4. One editing surface, with what a page needs to stop swapping

`OrgEditor` is the only place text is written. Three primitives were missing for
a page to stay in it:

* `focusOnMount` — an editor that is one entry of a stream must not take the
  keyboard, and must not claim to be "the editor I am writing in" (`ADR-0062`)
  until somebody puts the caret there;
* an `editable` compartment — selection mode and a read-only showing use the
  same surface, so the reader's place and the undo history survive;
* `revealLine`/`lineTop` — a line is how an outline, a reference or a
  `?section=` address says where to go, and only the editor's layout knows where
  a line is. The mark is the `data-highlighted` attribute the reading surface
  already uses.

Text handed down from the parent is adopted **unless** the editor has the
keyboard and has edits the parent has not written back: replacing those would
throw away what the writer typed. A replacement the caller marks with
`externalRevision` is adopted at once, because an undo from the workspace's own
history is meant for now.

### 5. A link or a block reference is followed from the caret

While a document was read, a link and a `((name))` reference were buttons. While
it is written, a plain click has to place the caret, so the move is offered
where the caret already is: `caretActionAt(text, caret)` finds what the caret
stands in, and the page draws one small chip beside it — 打开 for a link,
跳到这里 for a block. The rule is shared with the reading surface's classifier,
so a target the application refuses to follow is not offered here either, and a
bare name this document claimed with `#+NAME:` stays text (`ADR-0018`).

A block reference is a place in **this** document, so it goes through the same
`section` namespace a heading uses: the line is revealed and marked, and the
address says where the writer is. `Mod/Ctrl`-click still follows a link directly
for someone who prefers the gesture.

The chip is not drawn while a selection exists or while a menu owns the place
under the caret — in both cases it would cover what the reader just picked out
or is still writing.

## Consequences

* Entering either surface no longer changes type, ink, heading height, tag shape
  or checkbox position; the remaining difference is the DOM itself, which is the
  next record's business.
* A heading is taller on the reading surface than it used to be, because the
  reading side now follows the editor rather than the other way round. That is
  the direction the change went: the editor's scale was already the one
  `ADR-0057` described.
* Writing on a line keeps its bullet or box, and the marker is one caret move
  away. A reader who wants to see the file still has source mode.
* `OrgText` has a prop that a caller can forget, so a document drawn without
  `face="document"` reads in the interface's face until somebody notices.
  `DocumentText` sets it once for the two places that draw documents.
* `lineTop` is measured from the layout, so a hidden editor, a line past the end
  of the document, and a page with no layout answer `null` rather than a guess.
* A focused editor that receives a replacement without an `externalRevision`
  waits for the writer to leave. A caller that replaces text while the writer is
  still there must say so, or the page will look one edit behind.
* The note page no longer has a reading mode: the toolbar's toggle, the reading
  body and the materials pane that lived in it are gone together, and
  `?section=`, an outline row and a block reference all reveal their line in
  the editor instead of switching surfaces. The reference column that stood
  beside the reading returns beside the document, by line rather than by
  section, in [ADR-0290](0290-a-reference-stands-beside-its-line.md) (`ADR-0285`
  §3 is superseded in part).
* A ticked checkbox writes the document once and asks for a save at once; it no
  longer waits for the editor to lose focus for the file to change.
* The chip follows the caret, so it is drawn while the editor has the keyboard
  and disappears when the caret moves off the link. A page that wants it gone
  on blur has to say so when the editor learns to report a blur.
* The journal's choice between its two surfaces is removed by
  [ADR-0291](0291-an-entry-is-always-the-editor.md), which is a page-level edit
  built on the primitives recorded here rather than a new capability.

## Alternatives considered

* **Make the reading surface the serif one and leave the editor alone.** The
  editor's face is the one a document is written in; changing it to match the
  summary style would have made the writing surface the odd one out.
* **Keep the heading's line box fixed in the editor.** It avoided the jump at
  the cost of headings that collide at large sizes; one leading for both is the
  smaller surprise.
* **Reveal markers only when the caret is exactly inside them, exclusive.** A
  caret at a marker's edge belongs to the marker in every other element here;
  inclusive is the one rule (`ADR-0044`).
* **A separate read-only component.** A second component is a second rendering,
  and the drift this record exists to stop is exactly what two renderings do.
* **Adopt every value the parent sends, as before.** It is what made a global
  undo and a note switch work, and it is also what could overwrite a keystroke
  that had not been saved. The revision counter is the caller saying which
  replacement it means.
* **Put the checkbox geometry in `features/org-editor/ui/`.** `OrgText` is
  shared code and must not import from a feature; the constants live in
  `shared/components/` for that reason.

## Compliance

* `OrgText.test.tsx` pins the two faces; `org-heading.test.ts` pins the single
  leading; `DocumentText.test.tsx` and `OrgEditor.test.tsx` pin the checkbox
  classes and the half-done box.
* `live-preview.test.ts` pins the marker ranges as the elements, and
  `OrgEditor.test.tsx` pins both behaviours: the box is drawn while the caret is
  elsewhere on the line, and `[ ]` comes back when the caret is inside it.
* `OrgEditor.test.tsx` pins `focusOnMount` (only the editor that asked claims
  the keyboard), the `editable` compartment (the same view, not a new one),
  `revealLine`/`lineTop` (the mark, its removal, and `null` past the end), and
  the adoption rule (deferred while typing, immediate for an external revision,
  landing on blur).
* `caret-action.test.ts` pins what the caret stands in: a link's edges, a bare
  name, a name the document claimed, a target it refuses, and a block
  reference. `NotePage.test.tsx` pins the page end to end: `?section=` marks its
  line with the editor still up, the outline jumps in the same surface, the
  chip on a `((block))` reveals the named line, and a dropped file lands where
  the caret is.
