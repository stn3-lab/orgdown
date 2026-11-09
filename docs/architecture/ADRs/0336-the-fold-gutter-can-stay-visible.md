# ADR-0336: The Fold Gutter Can Stay Visible

* **Status**: Accepted, revised by `ADR-0337` and `ADR-0338`
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Scope**: `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/features/org-editor/ui/OrgEditor.tsx`,
  `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `docs/design-system.md`

## Context

> **Revision note:** `ADR-0337` keeps this quiet default and extends the same
> gutter to source-range disclosure. `ADR-0338` places both preferences under a
> master gutter switch: hiding the column does not remove its folding or drag
> capabilities.

Fold chevrons were revealed only when the pointer entered the gutter. That keeps
a page calm, but Org users often navigate and fold by keyboard. For them the
gutter's existence is important before the pointer arrives, and repeatedly
probing an invisible margin is unnecessary friction.

The product does not want a second always-on column of icons for every reader.
The preference therefore belongs to the workspace and defaults to the quiet
behaviour.

## Decision

1. Add `showEditorGutter` to workspace settings, defaulting to `true`.
2. Expose it as `显示折叠与拖拽边栏` in the editing settings. Turning it off
   hides the complete fold-and-drag column and removes the document shell's
   compensating gutter offset.
3. Add `alwaysShowFoldGutter` as a subordinate preference, defaulting to
   `false`. Its row is shown only while the gutter itself is visible.
4. Apply both preferences through editor attributes and a Compartment, so
   changing either updates the current editor without remounting CodeMirror or
   losing the caret.
5. Hide the mounted gutter with `display: none`; do not remove the fold or drag
   extensions. Keyboard folding and source disclosure remain available.
6. Keep the control state quiet. An available chevron appears when the pointer
   enters the gutter; the `常驻显示折叠条` preference may keep heading chevrons
   visible instead. The drag handle remains absent until hover.
7. Make the drag grip one step larger than the fold chevron. Both remain
   vertically centred in their own gutter cells, so the larger hit target does
   not shift either glyph away from the line it belongs to.
8. Let the workspace preference own visibility at every window width. A
   viewport rule must not override an explicitly enabled gutter; on a narrow
   window the reader can still turn it off from Settings.

## Consequences

* Keyboard-oriented users can see where folding is available before pointing.
* Readers who prefer a cleaner page can remove the entire column, while still
  retaining folding commands.
* Hiding or restoring the gutter is live and persistent; it does not add an
  editor remount or discard undo history.
* A persistent gutter consumes a small amount of horizontal margin but does not
  change the document's source or line geometry. A hidden gutter does not keep
  that margin behind an invisible column.
* A narrow window no longer contradicts the gutter setting. The setting has one
  effect everywhere, so "on" cannot silently render as "off".
* The control margin stays out of the reading surface by default. Folding has an
  optional persistent state; dragging remains an action revealed by hover.
* Source-range chevrons share the gutter's visibility preference, but retain
  source-specific accessible labels and the same action as the opener arrow.

## Alternatives considered

* **Make the gutter permanently visible for everyone.** Rejected: it competes
  with the writing and ignores the established quiet default.
* **Show it only while the editor has focus.** Rejected: focus changes are too
  frequent to communicate a stable structural preference.
* **Enlarge the source text instead of the grip.** Rejected: hit target size is
  independent of text size, and the source should not move for pointer ease.

## Compliance

* `workspace-settings.test.ts` covers both defaults and persisted values.
* `SettingsSurface.test.tsx` verifies the master switch, its write and the
  subordinate fold-strip row.
* `OrgEditor.test.tsx` verifies live hiding without rebuilding the view, the
  live fold-strip attribute and the larger grip.
* `editor-extensions.test.ts` verifies that the mounted gutter is hidden through
  one editor attribute.
* `editor-extensions.ts` keeps both gutter cells centred, hides the drag handle
  until hover, and keeps the optional persistent chevron state.
