# ADR-0331: The Editor Has One Projection Over an Incremental Structure

* **Status**: Accepted, revised by `ADR-0334` and `ADR-0337`
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0006`, `ADR-0044`, `ADR-0047`, `ADR-0048`, `ADR-0329`,
  `ADR-0330`
* **Scope**: `apps/web/src/features/org-editor/`,
  `apps/web/src/features/document-metadata/`,
  `apps/web/src/pages/NotePage.tsx`, `apps/web/src/pages/NoteSurfacePage.tsx`

## Context

The editor had become a second rendering engine beside CodeMirror. Source text
and preview widgets were both mounted permanently, and a CSS class switched
which face was visible. That kept a preview node alive across a caret move, but
it also gave one element two DOM representations, two hit-test surfaces and two
places where an edit could invalidate layout.

The custom pointer selection layer existed to compensate for that split. It
read `caretPositionFromPoint`, translated the DOM node back into a CodeMirror
position, and replaced CodeMirror's own mouse-selection strategy. The same split
also forced block widgets to reserve height for React portals and then ask
CodeMirror to measure again.

Structure was duplicated as well. Live-preview decorations, folding, code
highlighting and block widgets each called whole-document parsers. A `WeakMap`
keyed by CodeMirror's immutable `Text` prevented repeated work within one
state, but every keystroke created a new `Text` and therefore a new full scan.
The React page received the complete document string on every transaction and
re-parsed it to derive the title, outline and reference inputs.

The problem is the architecture, not CodeMirror. Replace decorations, widgets,
folding, selection, IME, undo and coordinate mapping are CodeMirror's native
model. The application was fighting that model by maintaining a parallel DOM.

## Decision

### 1. CodeMirror owns one projection

The editor has exactly one DOM representation of the document:

* source that is being edited is the real CodeMirror text;
* syntax that is not being edited may be replaced with a standard
  `Decoration.replace()` widget;
* invisible syntax uses `Decoration.replace({})`;
* block content may use a standard block replacement widget;
* no source face and preview face are mounted at the same time.

The old `SOURCE_FACE_CLASS`, `PREVIEW_RETIRED_CLASS`,
`SourceRangeWidget`, custom pointer hit-testing and `mouseSelectionStyle`
extension are removed. A widget is never given a private source-range attribute
to compensate for CodeMirror's coordinate map.

Selection still decides what is source and what is drawn. A plain click is
mapped by CodeMirror before the selection-triggered decoration update, so the
source is revealed only after the caret position is established.

### 2. One incremental structural field serves every editor feature

`orgStructure` is a CodeMirror `StateField<OrgStructure>`. It owns:

* headings and their line ranges;
* document blocks, including tables, drawers and delimited blocks;
* document metadata and its preamble;
* include directives and displaced title/subtitle keywords;
* the document line count and a revision number.

The field is rebuilt only when a transaction changes the structural signature
of a touched line or changes the number of lines. Editing prose, a table cell,
a keyword value or a drawer body reuses the existing structure. Structural
edits such as inserting a headline, opening a block or changing a block name
rebuild it once.

All editor consumers read this field:

* live-preview block selection;
* heading folding;
* source-code highlighting;
* outline publication and snapshot consumers;
* metadata and reference range materialisation.

No editor feature scans the complete document independently.

### 3. Block widgets replace a range instead of hiding a second face

A drawn table or property list is a block `Decoration.replace()` over the
source range. A folded preamble, drawer or delimited block does the same. When
the caret enters the range, the replacement is removed and the real source
appears.

An expanded drawer or block is ordinary source. Its disclosure affordance is a
widget at the edge of that source, not a duplicate copy of the source body.

### 4. React receives snapshots, not keystrokes

The editor remains the authority for text. `onChange` is a coalesced snapshot
reported after a short idle interval, not a synchronous copy of the document
for every transaction. `onSave` still receives the exact current document from
the editor at the moment saving is requested.

The page therefore updates title, outline and metadata from a low-frequency
snapshot while typing stays inside CodeMirror's transaction loop.

### 5. Native editing semantics are not patched

IME composition, undo history, word selection, drag selection, multi-cursor
selection, pointer placement and vertical motion stay with CodeMirror. The
application adds only domain commands: Org structure, folding, block movement,
link following and save.

### 6. Vertical line spacing belongs to the measured line box

CodeMirror's height map measures a line's border box, while CSS margins move the
painted line without changing that measured box. Heading margins therefore made
`posAtCoords` drift farther from the pointer as a document scrolled, and the
same stale geometry produced blank bands during long-document scrolling.

Editor line spacing must use padding (or a decoration that contributes real
height), never vertical margins on `.cm-line`. Visual rhythm remains a theme
decision; coordinate correctness is not.

## Consequences

* Pointer placement and caret rendering share CodeMirror's own geometry.
* A preview widget no longer needs to stay mounted while hidden. It is either
  the visible representation of a range or it does not exist.
* A React portal can be recreated when a range switches between source and
  drawing. Correctness no longer depends on node identity across that switch.
* A single structural result removes parser disagreement between decoration,
folding and code highlighting.
* Ordinary typing does not rebuild the structure. Structural edits pay one
  rebuild, not one rebuild per consumer.
* A selection-only transaction reuses the structural projection, block source
  strings and unchanged block widgets. Only the block whose caret face changed
  is filtered out of and re-added to the persistent decoration set.
* The page can render a current title or outline shortly after typing without
  copying the complete document for every character.
* Inline metadata remains exact Org source. Expanded metadata is the same
  CodeMirror text as prose; collapsed metadata is one replacement widget.
* Scrolling a long document does not accumulate a mismatch between painted
  headings and CodeMirror's measured height map.
* Tests that used to inspect two faces now inspect the visible projection and
  the editor state separately.

## Alternatives considered

* **Keep two faces and improve measurement.** Rejected: it preserves the
  structural cause of the coordinate mismatch.
* **Replace CodeMirror with a rich-text editor.** Rejected: it gives up exact
  source preservation, Org syntax, IME behaviour and CodeMirror's mature
  selection model.
* **Render all previews in an overlay.** Rejected: it creates permanent scroll
  and measurement synchronisation between two layout systems.
* **Use a full Lezer grammar immediately.** Deferred. The structural index is
  the stable seam: a future Lezer grammar can replace its producer without
  changing projection, folding or React snapshot consumers.
* **Send the complete document to React once per frame.** Rejected: frame-rate
  copying still keeps the page coupled to every keystroke; an idle snapshot is
  the lower-frequency contract the page actually needs.

## Compliance

* `org-structure.ts` owns the structural field and its rebuild predicate.
* `previewBlocksFromStructure()` caches the complete block projection by
  immutable `Text`, drawing mode and structural value, so a caret move does not
  walk every block in the document.
* Ordinary input paths map existing block and code decorations with
  `DecorationSet.map()`; a full rebuild is reserved for a structural change or
  an edit that intersects a drawn block.
* Selection-only changes use the block part cache and
  `DecorationSet.update()` to replace only the block whose face changed.
* `inlineSourceExpansion` preserves its value identity when no disclosure
  changed. A selection-only transaction must not masquerade as an expansion
  change and trigger a complete block projection rebuild.
* `editor-extensions.ts` consumes that field for preview blocks and
  decorations, and contains no source/preview face pairs.
* `folding.ts` reads headings from the same field. Drawers and delimited blocks
  read their source disclosure from the block projection.
* `code-highlight.ts` reads delimited blocks from the same field.
* `OrgEditor.tsx` contains no application pointer hit-testing and uses
  CodeMirror's native selection style.
* `OrgEditor` reports `onChange` through a coalesced snapshot.
* `ORG_EDITOR_THEME` gives headings vertical padding rather than margins, and
  its theme test rejects a return to margin-based line geometry.
* Focused tests cover structural reuse, preview-projection cache reuse,
  disclosure-field identity on caret movement, single-face projection, native
  pointer selection, folding, metadata replacement and snapshot cadence.
* `scripts/live-preview-stability-probe.mjs` is rewritten to assert one visible
  face and a caret line that matches the pointer, rather than node identity
  across hidden faces.
