# ADR-0048: A Block Folds Into Its Name

* **Status**: Accepted, revised by `ADR-0331`, `ADR-0335` and `ADR-0337`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/{live-preview,editor-extensions}.ts`,
  `shared/components/{OrgText,org-block-classes}.ts`);
  `F-OE-003`; `ADR-0002`, `ADR-0044`, `ADR-0046`, `ADR-0047`;
  proposal: `docs/design/obsidian-alignment.md` (L2 item 4)

## Context

`ADR-0047` taught the editor to draw a table, which was the last thing in `L2`
that the reading surface had already answered except one: `#+BEGIN_SRC`,
`#+BEGIN_QUOTE` and their siblings still showed both marker lines while writing.
The reading surface had folded them since `ADR-0046`.

A table is *replaced* by its drawing; a delimited block is not. Its contents are
the code, or the quotation — the thing the reader came for — so the only thing
live preview may take away is the pair of lines that delimit it.

## Decision

### 1. The opening marker becomes a label

`#+BEGIN_SRC python` is replaced by a small label reading `SRC · python`: the
marker is punctuation, but *which* block this is and what language it holds is
worth knowing while reading the code. The name is upper-cased as Org writes it;
the argument is left alone, because a language is written the way its author
writes it.

The closing marker is simply hidden: it says nothing a reader needs, since the
block has visibly ended and the next line is the next line. A block that was
never closed has no closing marker to fold, which is Org's reading of it.

### 2. The contents carry the panel

Each content line gets a line decoration with the shared block classes — a bar
and muted text for a quotation, a panel and the mono face for code — which is
what lets the block read as one thing without a character being hidden.

The padding comes from the editor's theme instead, and that is not an accident:
`.cm-line { padding: 0 }` is what makes CodeMirror lines align with the rest of
the interface, and a CodeMirror theme rule beats a utility class. Colour,
background and the bar stay shared; only the spacing is per-surface, and the
reason is written where the rule is.

### 3. The rule is still the caret's element

Revealed while the caret is anywhere in the block, folded while it is outside —
the same rule as emphasis, links, tables and task lines (`ADR-0045` §4). Arrows
walk into a folded block rather than over it, because the keymap that
`ADR-0047` added reads the same block field.

## Consequences

* `L2` in `docs/design/obsidian-alignment.md` is complete: checkboxes, media,
tables and blocks are all drawn where they are read.
* A quotation and a code block are now drawn in three situations — read, written,
and folded behind a label — and two of the three cannot share a component,
because their contents are still the user's text. `org-block-classes.ts` is what
is shared instead.
* The editor's theme owns one thing the shared classes cannot: the spacing inside
a block. That is a place someone could later "fix" by adding a utility class that
silently loses; the comment in the theme is there for them.

## Alternatives considered

* **Hide both markers outright.** Rejected: a code block with no label leaves the
  reader guessing whether it is Org, Python or a shell session, which is the one
  thing the marker was carrying.
* **Replace the whole block with a rendered panel**, as the table does. Rejected:
  the contents are editable text; rendering them would mean either a second
  editor or a dead rectangle in the middle of a note.
* **Give the label a `language-python` style with syntax colours.** Rejected for
  now: the editor highlights Org, not Python, and inventing a second highlighter
  for a label would be the start of a language bundle nobody asked for.

## Compliance

* `apps/web/src/features/org-editor/model/live-preview.test.ts` — a delimited
  block is offered with both marker ranges, and with no closing marker when the
  block was never closed.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — the markers fold
  away while the caret is outside the block, the contents stay, and the source
  returns when the caret is inside it; the document is unchanged either way.
* `apps/web/src/shared/components/OrgText.test.tsx` — the reading surface draws
  the same two blocks from the same grouping.
