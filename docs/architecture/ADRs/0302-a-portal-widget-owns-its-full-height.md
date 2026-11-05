# ADR-0302: A Portal Widget Owns Its Full Height

* **Status**: Accepted
* **Date**: 2026-11-01
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/features/org-editor/ui/{table,properties,include,embed}-widget.ts`,
  `scripts/line-preview-probe.mjs`

## Context

CodeMirror creates a block widget before React portals its content into that
node. Until the portal commits, the node has no content and no height, so the
editor measures a placeholder. Once the table, property drawer, included file
or video card appears, the visual block grows while CodeMirror's coordinate map
still describes the empty placeholder.

A stale coordinate map is not only a cosmetic error. A click below the block can
be mapped to the following source line, Arrow Down can skip a line, and the
caret's line-preview boundary can move away from the line the pointer visibly
touched. The failure is intermittent because it depends on when the portal
received its content and whether that content later grew.

Two independent causes have to be handled:

1. the portalled component's vertical margins can collapse through the widget
   node, so its measured box is shorter than the content a reader sees;
2. asynchronous content such as an included file or an image can change the
   node's height after the first portal commit, without causing another editor
   decoration rebuild.

## Decision

### 1. A portal host establishes a block formatting context

Every block portal host carries `cm-org-portal-block`. The editor theme gives
that class `display: flow-root`, so the component's margins remain inside the
host and CodeMirror measures every pixel the reader sees.

Widgets do not also add Tailwind's `block` utility. One display declaration is
enough, and two equal-specificity declarations whose winner depends on stylesheet
order are a latent layout bug.

### 2. The editor remeasures after asynchronous growth

`OrgEditor` requests a measure after the portal effects commit and observes each
block host with `ResizeObserver`. Any later border-box change requests another
measure, covering included text and media that arrive after first paint.

The observer is an editor-layout concern, not a component concern. A table or
video card does not know that CodeMirror owns a coordinate map.

### 3. Widget content remains the reading surface's content

The rule does not introduce a second table, property list, include renderer or
video card. Those components still render once and are portalled into the host;
the fix changes only the host's box and the editor's measurement lifecycle.

## Consequences

* Clicks, keyboard vertical motion and line-preview activation agree with the
  lines a reader sees, including below multi-line blocks.
* Blocks that load or grow asynchronously no longer leave stale coordinates.
* A new block portal has two obligations: add `cm-org-portal-block` to its host
  and leave height changes observable.
* The editor may request an extra measure after a block grows. This work is
  limited to widget layout and does not rebuild the document.

## Alternatives considered

* **Measure only when the widget first appears.** Rejected: the portal has not
  rendered yet, and asynchronous content has not arrived.
* **Add fixed heights to widgets.** Rejected: tables, includes and media have
  content-dependent heights; a fixed box would crop them or leave dead space.
* **Make the React component call `requestMeasure`.** Rejected: it would couple
  reading components to CodeMirror and fail for components rendered elsewhere.
* **Use `display: block` instead of `flow-root`.** Rejected: block does not stop
  child margins from collapsing through the host.
* **Keep both `block` and `cm-org-portal-block`.** Rejected: the declarations
  compete at equal specificity and make correctness depend on CSS insertion
  order.

## Compliance

* `ORG_EDITOR_THEME` maps `.cm-org-portal-block` to `display: flow-root`.
* Table, properties, include and embed widget hosts all carry that class.
* `OrgEditor` measures after portal commit and on `ResizeObserver` changes.
* `scripts/line-preview-probe.mjs` covers mouse clicks, Arrow Up and Arrow Down,
  tables, code blocks, blank lines and IME composition.
