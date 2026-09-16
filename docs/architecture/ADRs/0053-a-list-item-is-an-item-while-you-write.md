# ADR-0053: A List Item Is An Item While You Write

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{live-preview,editor-extensions}.ts`,
  `features/org-editor/ui/bullet-widget.ts`); `F-OE-003`; `ADR-0002`, `ADR-0044`, `ADR-0052`;
  proposal: `docs/design/obsidian-alignment.md` (L4)

## Context

The reading surface has drawn a list as a list for a while: `OrgText` asks
`listItemOf` (`packages/orgdown-core/src/org/edit.ts`) for the item's shape, keeps the written
indentation, and draws `•` where an unordered marker was. The editor drew the three characters
`- `.

That was the last place the two surfaces answered "what is on this line" differently — and with
`ADR-0052` the same line can now be a highlighted Python block in one surface and a marked-up
list in the other. `L4` of `docs/design/obsidian-alignment.md` named the fix.

## Decision

### 1. The marker becomes a bullet while the caret is elsewhere

An unordered list marker (`-`, `+`) is replaced by a bullet widget; the item's text stays where
it is. The indentation is **not** part of the span, so a nested item still sits under its parent
— the reading surface keeps it for the same reason.

### 2. A number is not replaced

`3.` is a number somebody chose and a list somebody is counting. Org's counter lives in the file,
so renumbering it on screen would be the editor inventing a value the document does not contain.
The reading surface keeps ordered markers as written, and so does this.

### 3. The line is the element

Putting the caret on the item brings its `-` back, and moving it away folds the bullet in —
the same rule as a heading, a link, a checkbox and a table (`ADR-0044` §2.1). The hidden range is
atomic, so the caret cannot sit inside a marker nobody can see, and the widget answers `false` to
`ignoreEvent`, which makes a click on the bullet a click in the text.

### 4. `*` is never a bullet

`listItemOf` already refuses a headline line (`ADR-0010`): `* [ ] a heading` is a task, not an
item. This decision inherits that rule by asking the same function rather than by matching a
character.

## Consequences

* The two surfaces now draw the same line the same way: bullet, checkbox, quote, code.
* The document is untouched by any of it — the bullet is a face on the text, and the test that
  matters asserts the document, not the DOM.
* `L4` is landed. What is left of the line-level rule is only what we deliberately do not do:
  an ordered marker stays written, and the leading whitespace of an indented block stays written.
* A hidden character is a character the user cannot see while reading, so the reveal rule is
  asserted per element in `live-preview.test.ts` and the behaviour is asserted in
  `OrgEditor.test.tsx`.

## Alternatives considered

* **Colour the marker instead of replacing it.** Cheaper, and it keeps the characters where the
  user expects them. Rejected: the reading surface draws a bullet, and two surfaces that answer
  one question differently is what this program exists to remove.
* **Replace ordered markers with a widget that renumbers.** It would make every list look tidy
  and would be wrong: the number on screen would stop being the number in the file, and Org's
  own `Tab` and export both read the file.
* **Hide the marker and draw nothing.** Then a list's items are simply unmarked, which reads as
  indented prose.

## Compliance

* `apps/web/src/features/org-editor/model/live-preview.test.ts` — an unordered marker is offered
  as a bullet, its indentation is not, an ordered marker is not offered at all, and a heading is
  still a heading.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the editor draws `• 牛奶` and
  `3. 第三步`, brings the `-` back when the caret lands on the item, and leaves the document
  exactly as it was written.
* `pnpm verify` — the whole gate.
