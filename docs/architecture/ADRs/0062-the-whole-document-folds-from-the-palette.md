# ADR-0062: The Whole Document Folds, From the Palette

* **Status**: Accepted, revised by `ADR-0337`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/focused-editor.ts`,
  `features/org-editor/ui/{EditorCommands.tsx,OrgEditor.tsx}`,
  `features/commands/CommandProvider.tsx`, `shared/components/layouts/Layout.tsx`);
  `F-OE-004`; `ADR-0013` (what folds), `ADR-0054` (the fold marker), `ADR-0060` (the outline);
  R44 (Obsidian: "To collapse all sections, open the Command palette, and then select **Fold all
  headings and lists**")

## Context

> **Revision note:** `ADR-0337` keeps drawer and delimited-block disclosure
  reachable from both their opener and the left gutter. The palette's "all"
  command still means every foldable heading, not every source range.

Folding has worked one section at a time since `ADR-0013`: the chevron in the gutter, `Cmd-Alt-[`,
`Cmd-Alt-]`. A long document's first useful act is the opposite of that — collapse *everything*
and look at the shape — and Obsidian puts it exactly where a reader would look for it, in the
command palette: "To collapse all sections, open the Command palette, and then select **Fold all
headings and lists**" (R44).

Two pieces were missing, and only one of them was the command.

## Decision

### 1. Two commands, in the window, acting on the editor you were in

`EditorCommands` registers 全部折叠 / 全部展开 once, for the whole window (`Layout`), and runs
CodeMirror's own `foldAll` / `unfoldAll`. Those walk the document asking `foldable` what folds, and
`foldable` consults our `foldService` (`folding.ts`) — so "everything" means every heading and
drawer Org has, from the same rule the gutter chevrons use. Nothing about *what* folds is decided
here.

A window-level command has to know *which* editor to act on, and the fact it needs is "the one I
was just in", not "the one that has focus now": opening the palette moves the focus. The editor
therefore records itself in a module-level slot when it is used (`focused-editor.ts`) — on a
document or selection change, and on mount — and clears that slot when it is destroyed, unless the
slot has moved on to another editor since.

### 2. The palette opens from inside the editor

This is the part the probe found, and it would have shipped a command nobody could reach.
`CommandProvider` skips every shortcut while the target is inside `[data-org-editor]`, for a good
reason — the editor owns its keys, so `Cmd+Z` is its own undo — and the rule was written for
*editing* keys. The palette is not one: its commands are what a writer reaches for *while writing*,
and folding the whole document is the clearest example of one.

The rule is now "the editor owns every key except the palette's", and the next palette-only command
will work for the same reason without anybody remembering this ADR.

## Consequences

* A long note can be read as an outline and put back, without touching the mouse, and the file is
  never edited by it: folding is a view of the text.
* `EditorCommands` is the first command registered by a *feature* rather than by the application
  shell. It shows the seam works — a feature can add a palette entry without teaching the palette
  about it — and it is where the next editor-wide command (fold by level, focus mode) will go.
* The palette's shortcut exception is a real behaviour change for every existing command: a command
  that was previously unreachable from inside an editor now fires there. Only commands that declare
  a shortcut are affected, and the palette is the one that does today.
* One slot holds one editor. Two editors side by side (a note and a chat, one day) would need a
  focus model rather than a slot; that is a decision for whoever builds the split view, and the
  module says so.

## Alternatives considered

* **A shortcut for fold-all** (Obsidian has none by default either). Folding everything is rare
  enough that a key would be borrowed from something else, and the palette is where the reference
  puts it.
* **Register the commands from the editor itself.** Simpler to wire — the view is right there — and
  it registers one copy per mounted editor, so the palette would list 全部折叠 three times on a
  timeline and run whichever registered last.
* **Find the editor by `document.activeElement`.** It is empty the moment the palette opens, since
  the palette took the focus, so the command would do nothing exactly when it was invoked.
* **Fold by level** (`Fold level 2`, as editors have). A real command and a different one: it needs
  a level, which needs a control, which is a menu rather than a palette entry.

## Compliance

* `apps/web/src/features/org-editor/model/focused-editor.test.ts` — the slot remembers the editor
  used last, forgetting an editor that is not the remembered one leaves the slot alone, and
  forgetting the remembered one empties it.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — an editor in a `CommandProvider`s:
  running `editor.foldAll` collapses the document (fewer rendered lines), `editor.unfoldAll` puts it
  back, and the document is byte-for-byte unchanged in both directions.
* Measured in the running app with a probe (`docs/guides/ui-probes.md`), through the real palette:
  `Cmd+Shift+P` inside the editor lists 全部折叠 / 全部展开; folding turns the demo note's 28 rendered
  lines into its 5 headings, each with a `…` chip; unfolding gives the document back.
* `pnpm verify` — the whole gate.
