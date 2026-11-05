# ADR-0295: Line Preview Reveals the Caret's Line

* **Status**: Accepted
* **Date**: 2026-11-01
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor`, `shared/lib/settings/editor-mode.ts`,
  `workspace-settings.ts`, `features/journal-settings`); `ADR-0002`, `ADR-0044`,
  `ADR-0047`, `ADR-0289`; proposal: `docs/design/obsidian-alignment.md`

## Context

Live preview (`ADR-0044`) makes Org syntax recede while the caret is elsewhere,
but its reveal boundary is an **element**. A writer who wants the whole current
line to look like the file has to enter each element separately. Typora's
widely used behaviour is different: it reveals the line being edited and keeps
the surrounding lines rendered.

That is a useful preference, but it is not the same rule as live preview.
Replacing live preview would make paragraphs and emphasis flicker while the
caret moves within a line, and it would discard the rule `ADR-0044` accepted for
the default surface. A third mode can offer the line-shaped trade while leaving
the existing mode intact.

Tables and other multi-line blocks make a literal "one line only" rule
untenable. A single source row beside rendered rows is neither a table to read
nor a table to edit. The line-shaped mode therefore has to treat a block the
caret is in as one editing unit.

## Decision

### 1. `editorMode` has three values

The workspace setting accepts:

* **`live`** (default): an element's source returns while the caret is inside
  that element;
* **`line`**: the caret's line is source, while the other lines stay drawn;
* **`source`**: every character is shown all the time.

The setting remains a workspace reading habit, not a per-device preference.
The names in the settings dialog are 「实时预览」, 「按行预览」 and 「源码」.

### 2. Multi-line blocks are revealed as whole blocks

When the caret is inside a table, a delimited block, a drawer or another block
that the preview normally replaces or decorates, line preview reveals the block
as one range. This keeps table columns, delimiters and block boundaries
coherent. The same boundary is used for syntax decorations inside the block, so
a table cannot be half source and half rendered.

`#+INCLUDE:` is deliberately not added to the reveal range: its directive line
is already visible and its included text is read-only content from another
file, not source this editor can edit (`ADR-0168`).

### 3. A line means the line the caret or selection touches

Any non-empty selection reveals every line it touches. The selection is not
rewritten and does not move. Moving the caret to another line moves the source
reveal with it; all other lines return to their rendered form.

### 4. Reconfiguration preserves editing state

The mode stays in the existing CodeMirror compartment. Switching between live,
line and source changes decorations in place, preserving the caret, selection,
IME composition and undo history. The editor is not remounted.

### 5. Drawing never changes the document

The file is untouched by the mode. Hidden punctuation is represented by
decorations and atomic ranges, and tests read `state.doc` rather than only the
DOM. Line preview is a view of the same document, not a second representation
of it.

### 6. Values-as-shapes remains an independent switch

`renderValues` works in both `live` and `line`. It answers whether values are
drawn as shapes; `editorMode` answers how much file syntax is shown. Keeping
the questions separate prevents a user who wants a Typora-shaped reveal from
also having to accept spoken dates and value chips.

## Consequences

* Live preview remains stable and default for existing users; line preview is
  opt-in.
* Line preview can expose more punctuation on the active line than live preview
  would, because the user asked for that whole-line boundary.
* Block-aware reveal costs one extra range set per decoration rebuild, but it
  avoids visually and semantically broken half-blocks.
* Settings and product documentation now describe three modes, and tests cover
  the persisted value, the settings control, the reveal boundary and the
  unchanged document.

## Alternatives considered

* **Replace live preview with line reveal.** Rejected: it changes the default
  accepted in `ADR-0044`, makes unrelated syntax appear and disappear as the
  caret crosses a line, and is not required to offer the Typora-shaped choice.
* **Reveal only the caret's physical line.** Rejected for tables and other
  multi-line blocks: it produces a half-rendered structure that cannot be read
  or edited coherently.
* **Use a split source/preview pane.** Rejected: it duplicates the document,
  halves the writing width, and is a different interaction from Typora's
  in-place editing.
* **Remount the editor when the mode changes.** Rejected: it loses the caret,
  selection and undo history for a preference that should feel instantaneous.

## Compliance

* `apps/web/src/shared/lib/settings/workspace-settings.test.ts` — `line`
  round-trips; unknown values still fall back to `live`.
* `apps/web/src/features/journal-settings/SettingsSurface.test.tsx` — the
  settings dialog offers all three choices and writes `line`.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the caret's line
  is source while its neighbour remains rendered; a multi-line block reveals
  as a block; walking into a drawn table crosses the blank lines around it
  instead of skipping the block; the document is unchanged.
* `apps/web/src/features/org-editor/model/editor-extensions.ts` — the line and
  block reveal ranges are produced from the same decoration pass.
* `scripts/line-preview-probe.mjs` — the browser-level contract: the setting
  takes effect, mouse and keyboard move the source boundary, empty lines can be
  current, IME composition does not move it, tables and code blocks reveal as
  whole blocks, and the mode is restored after the probe.
