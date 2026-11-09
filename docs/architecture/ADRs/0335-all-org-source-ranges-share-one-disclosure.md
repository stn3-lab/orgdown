# ADR-0335: All Org Source Ranges Share One Disclosure

* **Status**: Accepted, revised by `ADR-0337`
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0048`, `ADR-0330`
* **Scope**: `apps/web/src/features/org-editor/model/{editor-extensions,org-structure}.ts`,
  `apps/web/src/features/org-editor/ui/{OrgEditor,information-widget}.tsx`,
  `apps/web/src/features/document-metadata/components/InlineDocumentSource.tsx`,
  `apps/web/src/features/org-editor/model/{editor-extensions,live-preview}.test.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx`, `docs/design-system.md`

## Context

Property drawers and delimited blocks describe different things, but the editor
had two different ways of drawing them. A drawer could become an inline source
region, while a delimited block reused a widget that replaced its opening marker
with a generated label and hid its closing marker. Editors without a document
information renderer took a different path again.

That split produced three visible inconsistencies. The folded marker did not
speak the file's own spelling, the block body did not use the same framed source
region, and an embedded editor could show a different disclosure from the note
page. It also made the source range harder to reason about because the fold
state and the visual frame belonged to separate components.

## Decision

> **Revision note:** `ADR-0337` replaces decisions 2 and 4-7 and the expanded-face
> description in the Compliance section. The shared source range, original
> marker chip, default states and native CodeMirror body remain in force;
> folded ranges now retain their opener line and the gutter drives the same
> disclosure state as the opener arrow.

1. Treat every drawer and every `#+BEGIN_*` / `#+END_*` range as one source
   disclosure, regardless of what the range means.
2. Fold the complete range into one source chip. The chip displays the original
   opening line, such as `:PROPERTIES:` or `#+BEGIN_QUOTE`, rather than a
   generated translation such as `块 · QUOTE`.
3. Start drawers folded and delimited blocks expanded. The user may toggle
   either state, and the override is stored by the range's source offset.
4. Expanded source remains native CodeMirror text. The editor adds line
   decorations for a shared background and draws the upper and lower rules with
   line pseudo-elements.
5. Put the opening and closing marker text on those rules. A surface-coloured
   mask around the marker breaks each rule visually without adding horizontal
   padding, height, or a second layout model.
6. Keep every source line aligned with prose. The frame extends around the text;
   it never shifts the first glyph inward.
7. Render delimited-block source at `--text-small`, one step below body prose.
   Drawer and preamble source keep the caption scale.
8. Let the editor provide the source disclosure itself when the host does not
   pass a document-information renderer. A note page may style the same
   disclosure, but it may not create a different block vocabulary.
9. Keep delimited blocks in the structural projection so language highlighting
   can still read the `SRC` argument and body from the same source.

## Consequences

* `:PROPERTIES:` and `#+BEGIN_QUOTE` now read as the source the author knows.
* A block has one fold model in note pages, embedded editors and future hosts.
* Collapsing a delimited block hides its body, matching the behaviour of a
  drawer. Expanding restores native editing, selection, IME and undo.
* The rule does not cross the marker glyphs, but it remains a normal line box
  measured by CodeMirror, so pointer placement and scrolling keep one geometry.
* CodeMirror's source is still authoritative. The visual frame cannot rewrite
  the document or introduce a view/edit round trip.
* Delimited block bodies are intentionally quieter than prose. The difference
  is small enough to preserve continuity and large enough to keep long code
  from becoming the page's visual centre.

## Alternatives considered

* **Keep a generated label for blocks.** Rejected: it translates Org into a
  second vocabulary and makes a folded marker harder to connect to the file.
* **Render a synthetic panel instead of native source.** Rejected: it would
  create a second editing geometry beside CodeMirror (`ADR-0331`).
* **Use borders with horizontal padding.** Rejected: padding moves the first
  glyph and makes the source body disagree with the prose column.
* **Use one canonical rendered label everywhere.** Rejected: drawers already
  worked as exact source, and the same treatment is the clearest option for
  blocks whose opening line carries a language or argument.

## Compliance

* `editor-extensions.ts` uses `InformationWidget` for drawers and delimited
  blocks and applies `cm-org-source-region` to every line in an expanded range.
* `OrgEditor.tsx` falls back to `InlineDocumentSource` when no host renderer is
  supplied.
* `org-structure.ts` creates a drawer source block even when document metadata
  rendering is not enabled.
* `OrgEditor.test.tsx` verifies the folded source line, expanded frame markers,
  block default state, body scale and unchanged source after toggling.
* `live-preview.test.ts` verifies that property drawers are offered as source
  ranges rather than structured cards.
