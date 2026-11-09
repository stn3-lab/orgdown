# ADR-0330: Document Information Stays Inline as Editable Org Source

* **Status**: Accepted, revised by `ADR-0331`, `ADR-0335` and `ADR-0337`
* **Date**: 2026-11-07
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0323`, `ADR-0324`, `ADR-0325`, `ADR-0326`,
  `ADR-0327`
* **Scope**: `packages/orgdown-core/src/org/document-metadata.ts`,
  `apps/web/src/features/document-metadata/`,
  `apps/web/src/features/org-editor/`,
  `apps/web/src/widgets/document-margin-panel/`,
  `apps/web/src/pages/NotePage.tsx`, `docs/design-system.md`

## Context

Document information was rendered as structured key/value cards in the right
evidence margin. That duplicated the file's own vocabulary in a second model,
made the right margin compete with references, and made it unclear where an
edit would be written. Org users already know that `#+KEY:` and drawers are the
source of truth. A structured inspector hid that fact behind a form.

The writing surface can show the same information more directly. It already
knows how to fold a source range and replace that exact range after an edit.
What it lacked was a consistent distinction between one-line properties,
drawers, and delimited blocks.

## Decision

1. Document information never enters the right evidence margin. That margin is
   for references and, later, comments that have their own identity.
2. Information is rendered in place as its exact Org source. There is no
   parallel key/value model, structured/source switch, source-line badge, or
   add-field form.
3. A single-line keyword such as `#+DOWNLOAD:` or `#+TABLE:` stays the real
   CodeMirror source line. A mark gives it a compact information treatment; it
   has no nested input and cannot fold because it has no second body. Clicking
   it places the native caret in the exact key or value being edited.
4. A drawer starts folded. Opening it reveals its real CodeMirror source lines
   in the same `EditorState`; there is no nested textarea or second editing
   model. An unclosed drawer stays visibly marked as unclosed.
5. A delimited block starts expanded. It may be folded manually, and its folded
   summary identifies the block name and arguments.
6. A contiguous file preamble is one inline source segment. It starts folded
   and opens the complete header source in place. Comments, repeated keys,
   disabled directives and unknown drawers survive exactly as written. A
   displaced `#+TITLE:` or `#+SUBTITLE:` below prose is still the document's
   identity and is drawn as the same editable keyword bubble rather than raw
   source.
   A delimited block and a preamble use the same source-range disclosure
   grammar: a caption and a small `ChevronDown`, with no rule, border, icon or
   permanent fill. At rest it is deliberately quieter than prose; hover,
   keyboard focus, expansion or the caret resting on the folded source raises
   it. A property drawer belongs to the heading above it, so the
   heading-to-section gap starts after the drawer.
7. Every save replaces only the source range represented by the inline editor.
   It does not serialize the document from a metadata model, rename keys,
   reorder entries, normalize casing, or move information to the file header.
8. Affiliated keywords remain on their own source line above the image or table
   they describe. A block's arguments remain part of the block source.
9. The right margin keeps reference point and segment identities, compact
   cards, and hover pairing. It does not use information-card identities.

## Consequences

* The file is visibly the only authority for document information.
* A reader can see where a value came from and edit it without leaving the
  sentence or component it belongs to.
* The right margin becomes narrower in purpose and no longer needs information
  tabs, summary cards, or metadata-specific settings.
* Users must understand a small amount of Org syntax. For an Org-first
  application this is preferable to learning an application-only schema.
* Inline source disclosure must preserve undo history, selection, line endings
  and CodeMirror's pointer geometry while the shared editor keeps focus.

## CodeMirror capabilities

The implementation uses CodeMirror's native document and projection lifecycle
rather than a second editable field:

* **One `EditorState`.** The complete `.org` source enters the same
  `EditorView` as the prose. Expanding a preamble, drawer or block reveals the
  real source lines, so caret motion, pointer hit-testing, IME composition,
  selection, undo and coordinate measurement all share one model.
* **Explicit disclosure state.** A `StateField` records whether each source
  range is expanded. Selection alone is not enough because an expanded block
  must stay open while the caret moves through its body and into following
  prose. The field maps positions through document changes.
* **One projected representation per range.** `orgStructure` supplies the
  structural ranges. A folded range is represented by a standard
  `Decoration.replace()` or line fold; an expanded range is the real source
  text. There is no duplicate source/preview face whose visibility is switched
  by CSS.
* **The disclosure header is a widget, never an editor.** It draws the compact
  summary and arrows; the body remains CodeMirror text. This keeps selection,
  IME and undo in one model. `ADR-0331` records the final projection rule and
  removes the earlier paired-face implementation.

## Alternatives considered

* **Keep both inline source and structured cards.** Rejected: two editable
  representations invite drift and make users choose which one is real.
* **Show keywords as read-only source and edit through a key/value row.**
  Rejected: a one-line value does not need a view/edit mode transition.
* **Make every information form collapsible.** Rejected: a keyword has no body,
  so a disclosure control would promise an expansion that does not exist.
* **Render all information expanded.** Rejected: a long header or drawer would
  push the document's prose away before the reader asks for it.
* **Keep information cards in the right margin as an alternate view.**
  Rejected: the margin is for references, and a second information surface
  makes the writing surface's source edits look secondary.

## Compliance

* `InlineDocumentSource` renders the disclosure header for `preamble`,
  `drawer`, and `block` shapes. One-line `keyword` lines remain native
  CodeMirror text with a source mark, so they have no nested input and no
  disclosure button. Preamble and drawers default closed; blocks default open.
* The folded disclosure is an ambient caption with no rule, border, fill or
  information icon. Its 10–11px label uses disabled ink at 40% opacity until
  hover, focus, expansion or caret selection. Preamble and property-drawer
  source use the caption scale; delimited-block source stays one pixel below
  the prose scale.
* `InformationWidget` draws only the disclosure for a drawer or delimited block.
  Its body is the real CodeMirror text, so selection, IME, undo and mouse
  geometry do not cross into a second editing model. Keywords never reach this
  widget.
* `previewBlocks()` emits component keywords as their own inline source rather
  than collecting them under a heading, paragraph, or block card.
* The retired `PreambleReferenceLine` textarea is removed. The complete file
  source enters `OrgEditor`, and `NotePage` saves it through `saveSource()`.
* `NotePage` converts body-only operations back into complete source with
  `replaceNoteBody()` and refuses block moves that would cross the title header.
* Reference scanning and citation coordinates use the complete source text.
  Search and snippets continue to use the body projection, so metadata does
  not appear as prose.
* `DocumentMarginPanel` carries references only; it contains no information
  cards or information tabs.
* Component, live-preview, page and browser tests cover native keyword source,
  folded drawers, expanded blocks, preamble editing, title metadata away from
  the first line, source/body line conversion, and the absence of information
  cards in the evidence margin.
