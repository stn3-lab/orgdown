# ADR-0047: A Table Is Drawn Until You Are In It

* **Status**: Accepted, revised by `ADR-0331`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{live-preview,editor-extensions,widget-host}.ts`,
  `features/org-editor/ui/{table-widget,OrgEditor}.tsx`, `shared/components/OrgTable.tsx`),
  `packages/orgdown-core` (`org/structure.ts`); `F-OE-003`;
  `ADR-0002`, `ADR-0044`, `ADR-0045`, `ADR-0046`;
  proposal: `docs/design/obsidian-alignment.md` (L2 item 3)

## Context

`ADR-0046` taught the reading surface to draw a table as a table. The editor —
the surface people actually write in — still showed a row of pipes, which made it
the last place where the two surfaces disagreed about what a table is.

The reason it had not been done is mechanical: a table is a *run of lines*, so
drawing it means replacing all of them at once with a block widget, and
CodeMirror treats block decorations differently from the marks and replacements
`ADR-0044` already used. Two of its rules shaped this record:

1. **Block decorations may not be provided by a view plugin.** They change the
   height of the document, so CodeMirror requires them to come from the state.
2. **A block replacement is opaque to cursor motion.** Arrowing down from the
   line above a drawn table lands *below* it.

## Decision

### 1. The table's rows are read by core

`tableContent(lines, start, end)` joins `documentBlocks` in `orgdown-core`: rows,
where the header ends, and the alignments from the rule. The reading surface and
the editor's preview both call it, so a table cannot change shape when it is
clicked. The reading surface's own copy of that logic was deleted, not kept.

### 2. The blocks are state, not a view plugin

`orgDecorations` returns the block field, `EditorView.decorations.from(field)`,
the per-line plugin, and the keymap. The field recomputes when the document
changes *or* when the selection moves — the caret is what decides whether a
table is drawn — and the per-line pass asks it which ranges are already covered,
because a mark inside a replaced block would be drawn over content nobody is
looking at.

### 3. Drawn while the caret is outside; source while it is inside

The reveal rule is `ADR-0045` §4 at the scale of a run of lines: a table is drawn
when the caret is anywhere outside its lines, and its pipes come back when the
caret is in it. Editing a cell is editing the file.

### 4. Reaching the block from the keyboard

Because CodeMirror's own vertical motion steps over a block replacement, Up and
Down get one extra job: when the caret sits on the line next to a drawn block,
the caret goes to the block's near edge instead of past it. Without this,
"arrow up into the table" would silently mean "jump over the table", and the only
way in would be a mouse.

### 5. One component draws the table

`OrgTable` is shared: the reading surface hands it the inline renderer it already
has, and the editor's widget hands its element to the same `WidgetHost` the
attachment widget uses (`ADR-0045`), which portals the component in. The host now
carries a request per kind — `media` or `table` — and the switch that builds it
is exhaustive, so a new kind is a compile error rather than a silent guess.

The host also stops being about attachments: it is the widget bridge, and the
counterpart of that change is that a host *without* an attachment renderer still
draws tables. A table is ours; a screenshot belongs to the layer that can read
the workspace.

## Consequences

* A note with a table reads, while being edited, the way it will be read.
* The editor can no longer be the surface where a table is only text — which was
  the last item of `L2` that the reading surface had already answered.
* `L2` has one item left: `#+BEGIN_SRC` / `#+BEGIN_QUOTE` folded into a label the
  way a drawer is quiet today.
* A drawn block is skipped by cursor motion, and the keymap is what makes that
  invisible. Anything that adds another block widget has to answer the same
  question.

## Alternatives considered

* **Draw the table from the view plugin like everything else.** Rejected by
  CodeMirror's own rule, and the error it raises is explicit.
* **Draw each table line separately** (`| a | b |` as a row of cell widgets).
  Rejected: a table is one object, and rows drawn one at a time cannot align
  their columns — the reason to draw it at all.
* **Leave keyboard motion alone and document "click to edit".** Rejected: the
  observable behaviour would be an editor where Up sometimes skips a block of
  the document.
* **Draw the table inside the widget with DOM APIs.** Rejected: it is the second
  renderer for tables, and the second one drifts (`ADR-0045`).

## Compliance

* `packages/orgdown-core/src/org/structure.test.ts` — `tableContent` reads rows,
  header and alignments, and has no header without a rule.
* `apps/web/src/features/org-editor/model/live-preview.test.ts` — a table is
  offered as one range of lines with everything needed to draw it, offsets
  included.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — a table is drawn
  while the caret is elsewhere and its source returns when the caret is in it;
  arrowing up from the line below walks into it; the document is never changed by
  either.
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface draws
  the same table component, with a tag inside a cell still a tag.
