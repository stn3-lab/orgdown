# ADR-0261: A Workbench Reads One Document in Two Views

* **Status**: Accepted
* **Date**: 2026-10-25
* **Deciders**: OrgDown maintainers (the Da Vinci interface pass)
* **Amended by**: `ADR-0262`: the two readings belong to a note; the standalone
  workbench destination and the 收集 / 整理 / 产出 sidebar grouping are removed.
  The 引用 half of that amendment is superseded by
  [ADR-0290](0290-a-reference-stands-beside-its-line.md): references stand beside
  the line that quotes them in 正文, and 画布 remains a reading of the same note.
* **Scope**: `apps/web/src/pages/ClusterBoardPage.tsx`,
  `apps/web/src/features/clusters/components/AnnotationWorkspace.tsx`,
  `apps/web/src/features/clusters/components/AnnotationRail.tsx`,
  `apps/web/src/features/clusters/components/MaterialInspector.tsx`,
  `apps/web/src/features/clusters/model/annotation-anchors.ts`,
  `scripts/cluster-workbench-probe.mjs`, `docs/product/zh-cn/features/F-OE-013.md`,
  `docs/design-system.md`, `docs/design/prototype/notes/design-system.md`

## Context

The workbench began as a canvas: one board, an output, and the documents those
texts reference. That model is still sound, but the canvas answered only one
question — how the material is arranged as a collection. It did not preserve the
main document as the place where the material is actually used. Opening a
workbench therefore made a continuous piece of writing look like a collection of
cards rather than a document supported by sources.

The product also borrowed the word "cluster" from an earlier workspace model.
That word suggested a set of members and a boundary around them. The current
object is more general: a place to collect, arrange and produce from limited
attention, with no assumption that the work is academic research. Its unit is
one main document; its materials are the things that document references.

There are two useful readings of that one structure. A reader can stay beside
the writing and see which source supports which sentence. Or they can look at
all the material together to arrange it. Treating those as separate products
would duplicate the material list, risk disagreement about what is on the
workbench, and lose the reader's place when they switch.

## Decision

### 1. A workbench is organised around one main document

A workbench is not a collection with an arbitrary member list. It is a reading
surface for one main document. The document's own references are the materials,
and the output named by `#+OUTPUT:` is the work the materials are meant to
support.

The interface calls this surface a **文稿**, the writing at its centre the
**当前文稿**, and the referenced objects its **资料**. `ADR-0262` removed the
separate workbench destination; these are now readings of that note.

### 2. Two views are two readings of the same materials

The workbench has two views:

* **引用** keeps the main document continuous and places its materials in a rail
  beside the writing.
* **资料画布** arranges the same materials spatially and keeps a material
  inspector beside the canvas.

Both views derive from the reference lines in the main document. Neither owns a
second material list, and no action is available in one view that creates
knowledge invisible to the other.

### 3. An annotation is a reference line, not a new record

The annotation rail is derived from each material's existing line number in the
main document. It does not add `:ANNOTATION:` properties, a comment database or a
parallel member model. A line that no longer exists is shown under
「还没放到正文」 instead of being guessed back onto a nearby sentence.

This preserves the workspace rule that the Org text is the only source of truth.
Deleting the annotation layout loses no fact.

### 4. The author's link label wins in the annotation rail

An index may identify a referenced document by its own title. When the author
writes `[[target][那条记录]]`, the link label is part of the sentence and is
therefore the name the annotation should show. The target document's own title
remains the name used by the canvas and inspector, where the object itself is
being described.

### 5. Selection is shared across readings

Selecting a material in the annotation rail highlights its line in the main
document. Activating that line selects the annotation card. Switching to the
canvas carries the same selection into the canvas and inspector, and
「在引用里定位」 carries it back.

Selection is ephemeral view state. It belongs to the current page visit and is
not written into the workspace.

### 6. The view belongs to the address

The current reading is encoded as `?view=annotations` or `?view=canvas`. A
refresh, browser history entry or shared link therefore returns to the same
reading. Card positions and zoom remain view state beside the workspace in
`.orgdown/clusters/<slug>.json`; they describe an arrangement, not a fact about
the Org document.

### 7. The writing stays continuous; only independent objects get surfaces

The annotation view keeps the main document as continuous writing rather than a
stack of content cards. The annotation rail, canvas nodes and inspector are
independent objects because they can be selected, opened or moved as units.

At desk width, the annotation rail is 275px, the writing column is at most
680px, and the canvas inspector is 294px. At phone width the rail follows the
document in one column and neither the document nor the rail scrolls sideways.

## Consequences

* The workbench now has a stable product vocabulary: 文稿, 当前文稿, 资料, 引用,
  画布 and 产出物.
* A material has one key across the annotation rail, canvas node, inspector and
  selection state.
* Stale or unresolved anchors remain visible under 「还没放到正文」 rather than
  silently disappearing from the annotation view.
* The canvas keeps its existing pan, zoom, fit, minimap, edges, filing and
  neighbour-panel behaviour.
* `scripts/cluster-workbench-probe.mjs` measures the 275px rail, the 680px
  writing column, bidirectional selection, address-backed view switching,
  canvas navigation, light and dark renders, and a 390px-wide layout.

## Alternatives considered

* **Treat the annotation view as a separate comments feature.** Rejected:
  comments would require a second store and would not be the references already
  written in the document.
* **Show the main document as another set of cards.** Rejected: it removes the
  continuity of the writing and makes it harder to see which sentence a source
  supports.
* **Give each view its own material list and selection.** Rejected: the two
  readings would drift, and switching would lose the object the reader was
  examining.
* **Persist selection in the layout file.** Rejected: a selection is momentary
  navigation state, not a workspace fact.
* **Infer a new line when the old anchor is stale.** Rejected: a plausible guess
  would present a source as attached to a sentence the author did not attach it
  to.
