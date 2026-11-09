# ADR-0054: The Fold Marker Is a Chevron, Not a Strip

* **Status**: Accepted, revised in part by `ADR-0337`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{folding,editor-extensions}.ts`,
  `features/org-editor/ui/{fold-marker,fold-chip}.ts`); `F-OE-004`, `F-OE-003`;
  `ADR-0013` (what folds), `ADR-0044` (the editing surface), `docs/design-system.md` §7

## Context

> **Revision note:** `ADR-0337` keeps this chevron for both heading subtrees
  and source ranges. A source range uses the same visual marker but carries a
  source-specific accessible label and shares its expansion state with the
  arrow beside the opener.

Folding has worked since `ADR-0013`: `folding.ts` answers *what* a heading folds,
and CodeMirror's `foldGutter` draws the marker. What nobody had looked at was the marker.

Measured in the running application (`docs/guides/ui-probes.md`), the default gutter was:

| Property | Value |
| :--- | :--- |
| background | `#f5f5f5` |
| border | `1px solid #ddd` on the right |
| colour | `#6c6c6c` |
| glyphs | `⌄` (`Fold line`) and `›` (`Unfold line`), with English tooltips |

On the black page the app defaults to, that is a **lit seam down the side of the card** — and
because the gutter is a rectangle inside a rounded card, it also squares off the top-left
corner. On a light page it is a grey band where the writing should start. It is not a
styling bug so much as a borrowed object: a code editor's gutter, drawn with a code editor's
materials, inside an interface made of Apple's.

## Decision

### 1. The gutter is a margin, not a strip

No background, no border, 0.9rem wide. What is left is the space the chevrons live in, which
reads as the card's own padding.

### 2. The marker is a chevron, drawn once

A single right-pointing chevron as inline SVG in `currentColor`; the "can fold" state is that
same chevron turned a quarter turn by a theme rule. Two icons would be two chances to point the
wrong way, and a font glyph would be a different glyph on every platform.

### 3. Quiet until the pointer is in the gutter; loud while folded

This is the rule both references converge on, quoted in `docs/research/references.md`:

* Obsidian — "You can fold headings and indented lists by **hovering the mouse cursor over the
  section you want to fold, and then selecting the arrow on the left**. **Folded sections show
  an arrow regardless of if you hover it or not**" (R44).
* VS Code — the icons live "on the gutter between line numbers and line start", and you
  "**move the mouse over the gutter** and click" (R45).

So: an unfolded, foldable section shows its chevron when the pointer is over the gutter; a folded
section always shows it, in the secondary ink rather than the disabled one. A column of arrows
competing with the writing all at once is what the first half of the rule avoids; a fold whose
state cannot be seen is what the second half avoids.

The gutter answers a click anywhere in its column, which is CodeMirror's own behaviour and stays
as it is.

### 4. The hidden text is a chip from this interface, not from CodeMirror's light theme

The `…` that stands in for a folded section was `background: #eee; border: 1px solid #ddd` — a
bright pill on a black page. It becomes the same grouped-background chip the rest of the app
uses, one size smaller than the writing, with a hover that says the chip is the way back. It is
built by `codeFolding({ placeholderDOM })` rather than by theming CodeMirror's internals, so the
click action stays CodeMirror's and only the face is ours.

### 5. The labels are the interface's language

`折叠` and `展开`, on `title` and `aria-label`, instead of `Fold line` / `Unfold line`. The
marker is `role="button"` and deliberately **not** a tab stop: CodeMirror's gutter is not
reachable by keyboard, and the keyboard path to folding is the fold keymap
(`Cmd-Alt-[`, `Cmd-Alt-]`) that `folding.ts` already installs. Claiming a tab stop here would
add a second, worse one.

## Consequences

* The editor's left edge is the card's padding again, in both appearances; a reviewer can check
  it with one probe (`pnpm check:ui`), and the numbers are in the Compliance section below.
* The affordance is fainter than a permanently visible chevron. That is the deliberate trade of
  §3, and it is mitigated from two sides: the gutter is narrow and reachable with the pointer,
  and the keyboard path never depended on seeing anything.
* A folded section is now visible from across the room (the chip and the secondary-ink chevron),
  which matters most exactly when it is easiest to forget: a note folded yesterday.
* Two more pieces of editor chrome are ours rather than CodeMirror's, which is the direction
  `ADR-0048` set: the library draws the mechanism, this project draws the interface.

## Alternatives considered

* **Keep the default glyphs and only remove the background.** Half the problem, and the leftover
  `⌄`/`›` pair is a different font's idea of a chevron in every browser.
* **Hide the gutter entirely and fold only by keyboard.** Loses the mouse path that both
  references spend their documentation on.
* **Always show every chevron.** Simple and discoverable, and it puts an arrow next to every
  heading in the document — the visual noise that made the strip worth looking at in the first
  place.
* **Show the chevron when the *line* is hovered (Obsidian's reading view).** Closer to Obsidian,
  and it needs a hovered-line state threaded into the gutter's marker: `markerDOM` receives only
  `open`, so it would mean rebuilding the gutter rather than configuring it. Recorded as the
  thing to do if the gutter ever feels too clever.

## Compliance

* `apps/web/src/features/org-editor/ui/fold-marker.test.ts` — the chevron exists as a drawing,
  the class says which state it is in, the label is in the interface's language, and it is a
  button that is not a tab stop.
* `apps/web/src/features/org-editor/ui/fold-chip.test.ts` — the chip uses the interface's
  materials, unfolds through CodeMirror's own action, and says what it is to a screen reader.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — folding from the gutter hides text,
  swaps the marker's label, gives the text back on a second click, and leaves the document
  byte-for-byte as it was.
* Measured in the running app after the change: `.cm-gutters` background `rgba(0, 0, 0, 0)`,
  border `0px`, width 14px; the marker is 14×14 with a 12px chevron, hidden at rest, secondary
  ink under the pointer; the folded chip is `bg-bg-ui` with `text-text-secondary`.
* `pnpm verify` — the whole gate.
