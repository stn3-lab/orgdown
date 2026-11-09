# ADR-0329: Live Preview Projects Two Stable Faces

* **Status**: Superseded by ADR-0331
* **Date**: 2026-11-07
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0044`, `ADR-0047`, `ADR-0048`
* **Scope**: `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `apps/web/src/features/org-editor/model/preview-shell.ts`,
  `apps/web/src/features/org-editor/ui/*-widget.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx`

## Context

Live preview originally treated the source and the drawing as alternatives. A
visible element used `Decoration.replace()` or a block replacement to remove
its source from the rendered document, then removed the replacement when the
caret entered the element. Reading and editing therefore produced different
DOM structures, measurements and, for a frame, different hit-testing.

The difference was observable as a click landing several lines away from the
pointer, jumps while scrolling, and loaded media or React portals being rebuilt
when a caret moved. Layout patches could reduce those symptoms, but they could
not remove the underlying cause: the editor was asked to keep coordinates stable
while its structure changed underneath them.

## Decision

### 1. Both faces are always mounted

Every live-preview element has a source face and, where it draws something, a
preview face. Both are kept in the document structure:

- the source face is a `Decoration.mark` over the real CodeMirror text;
- the preview face is a widget at the same position;
- block previews keep their widgets mounted and fold the source lines with line
  decorations rather than replacing the lines.

Moving the caret changes which face is visible, not which faces exist.

### 2. Visibility is a class switch

`cm-org-source-folded` hides a source face that is not being edited.
`cm-org-preview-retired` hides a preview face while its source is being edited.
Both are toggled with class state; neither face is destroyed or recreated.

The classes live in `model/preview-shell.ts` so the line decoration pass and
the widgets cannot disagree about their spelling.

### 3. Widget state changes in place

A widget's `eq()` includes whether its preview is retired. When only that state
changes, `updateDOM()` toggles the class on the existing root node. The root,
its React portal and any loaded image, video or table DOM survive the caret
entering and leaving the element.

Widgets that would have to change their content return `false` from
`updateDOM()` and are rebuilt normally; the stable projection is a rule about
presentation changes, not a promise that every content change is incremental.

### 4. A preview carries its source range

A widget's text is not a text node in CodeMirror's document DOM, so
`EditorView.posAtDOM()` cannot map a browser caret inside it. Every inline
preview is wrapped in `SourceRangeWidget`, which annotates the existing root
with `data-org-source-from` and `data-org-source-to`. Pointer selection reads
that range directly before falling back to the browser hit-test.

This is what makes a click on a rendered link behave like a click on its
source: it lands on the source line, reveals the source face, and leaves the
preview node mounted underneath. The wrapper's equality ignores absolute
positions, so edits above a widget update the annotations without rebuilding
its portal or media DOM.

### 5. Only invisible source is atomic

The source range becomes an atomic range only while its preview is visible and
the source is folded. A caret must not be placeable inside characters nobody
can see. When the source is visible, those characters are ordinary editable
text again.

### 6. The file remains the only source of truth

Hiding or drawing a face writes nothing. `EditorState.doc` remains the document,
and tests that care about content read the state rather than the combined text
of the two DOM faces.

### 7. Tests read the face the user sees

Because both faces remain connected, `textContent` contains both. Tests that
describe the visible surface walk the DOM while skipping
`cm-org-source-folded` and `cm-org-preview-retired`; tests that describe the
file read `state.doc`. Assertions must not treat raw `textContent` as the
document.

## Consequences

* Caret movement no longer replaces the structure that CodeMirror just measured.
* Clicking and typing operate on the same source nodes in both visual states.
* Portals, media elements and component-local state survive reveal and conceal.
* The editor holds a few hidden nodes per decorated element and block. This is
  the deliberate cost of stable geometry.
* CSS visibility is now part of correctness: a missing hidden-face rule would
  show both projections at once.
* Widget implementations must keep `eq()` and `updateDOM()` aligned. A new
  widget state that affects rendering must be included in both.
* Test helpers must distinguish the file, the source face and the preview face.

## Alternatives considered

* **Keep replacement expressions and compensate with measurement.** Rejected:
  it leaves the document structure changing exactly when browser hit-testing
  and CodeMirror geometry need to agree.
* **Draw the preview in a separate overlay.** Rejected: it duplicates the
  document's layout and makes scrolling synchronisation a permanent source of
  drift.
* **Render only one face and recreate it on every selection change.** Rejected:
  it preserves the original remount, portal and media churn.
* **Keep both faces in the accessibility tree.** Rejected: the hidden face is
  marked `aria-hidden`; duplicated document text would be misleading.

## Compliance

* `OrgEditor.test.tsx` verifies that source and preview nodes remain connected
  across caret movement for links and tables, and that clicking a preview widget
  maps to the source range it carries.
* Live-preview and editor-extension tests verify that hidden source ranges are
  atomic and that the document text is unchanged.
* `NotePage` tests read only the visible projection when asserting what a
  reader sees.
* `scripts/live-preview-stability-probe.mjs` clicks a rendered link in a real
  browser and checks the caret line, source reveal and preview node identity.
* The editor theme owns the two hidden-face classes and the widget contract
  documented in `preview-shell.ts`.
