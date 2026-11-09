# ADR-0338: Heading Hierarchy Uses Type Scale and Prefix Width

* **Status**: Accepted
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0057` (the heading scale and how much hierarchy the type
  carries on its own)
* **Scope**: `apps/web/src/shared/components/{org-heading,OrgText}.tsx`,
  `apps/web/src/features/org-editor/model/live-preview.ts`,
  `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `apps/web/src/features/org-editor/ui/heading-prefix-widget.ts`,
  `apps/web/src/features/journal-settings/SettingsSurface.tsx`,
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `apps/web/src/pages/NotePage.tsx`,
  `docs/design-system.md`

## Context

Drawing a heading without its stars left size as the only visible sign of its
level. The previous scale stepped from 1.5em to 1em, but adjacent levels were
still easy to confuse in a long Org document with many third- and fourth-level
headings. A later revision also shows the hierarchy through the horizontal
placement of the complete section.

Org already expresses hierarchy in the source as stars and the spaces after
them. Live preview hides those characters while the caret is elsewhere. If the
hidden prefix has no width, revealing it moves the title to the right, and the
source and preview faces stop sharing one text axis.

An earlier version moved the complete section by one cell for each heading
level, but calculated that cell from the heading's own font size. Each heading
level therefore had a different star width and section step, so the same Org
structure changed geometry as its type scale changed. Another version removed
section indentation altogether; that made body text ignore the heading that
owned it.

## Decision

1. The six heading sizes are `1.9em`, `1.62em`, `1.4em`, `1.22em`, `1.1em` and
   `1em`, with weight 600 and the shared heading leading.
2. A hidden heading prefix is replaced by a blank slot with the same number of
   monospace cells as the authored stars and following spaces. The title
   therefore begins at the same horizontal position in live preview and source
   mode.
3. One prefix cell is a **body-content** unit
   (`--org-heading-prefix-cell`, currently `0.5 ×` body size), not a character
   from the heading's own font. The prefix slot is `cells × that unit`, so `*`,
   `**` and `***` share one width rhythm across all six heading sizes.
4. `标题与正文缩进` restores the section-level choice. A heading is already
   moved by its authored prefix slot and receives no extra section padding.
   `按层级` starts level-one body lines after the same `* ` prefix and adds one
   fixed content cell per deeper level; `不缩进` sets the step to zero. The
   default is `按层级`.
5. The section step is the same root variable as one prefix cell
   (`--org-section-indent-step`). Changing the reader's body size therefore
   scales the complete hierarchy together, while changing a heading's type
   scale cannot alter it.
6. The section class applies to prose, directives, drawers, expanded source
   regions, tables and property blocks, so each line starts where the title of
   the heading that owns it starts. Headings do not receive the class: their
   prefix slot already carries the hierarchy. The class is present in live
   preview and source mode, so switching faces does not change the writing
   axis.
7. Source mode still shows the file's actual prefix. The reserved slot and the
   source prefix use the same fixed cell unit, so revealing the stars does not
   move the title.
8. The reading surface uses the same type scale as the editor. Hierarchy remains
   shared even though the reading surface has no live source-prefix transition.
9. The code-control margin is a separate editing preference. It does not
   participate in heading hierarchy and is governed by `ADR-0336`.
## Consequences

* Heading levels remain distinguishable without colours, numbering or
  decorative markers.
* Prose visibly follows the title of the section that owns it without acquiring
  a different indentation when the heading's font size changes.
* A nested heading is not indented twice: once by its prefix and again by
  section padding.
* Entering a heading reveals its stars inside the reserved prefix slot, so the
  title does not jump horizontally when the source face returns.
* Deep heading titles still consume the width of their authored prefix. That is
  a property of the source the user wrote, not additional interface padding.
* The preference travels with the workspace. `不缩进` keeps every section on one
  axis for readers who prefer the full measure.
## Alternatives considered

* **Use only a much larger type scale.** Rejected: making every level large
  enough to distinguish it from its neighbour lets lower headings compete with
  prose.
* **Move each complete section by a heading-size-dependent cell.** Rejected:
  title levels would carry different star and indent geometry even when their
  Org depth was the same.
* **Give each heading level a colour.** Rejected: colour would become document
  hierarchy rather than a semantic signal.
* **Prefix rendered headings with numbers.** Rejected: the numbering is not in
  the Org source.
* **Keep the stars visible in live preview.** Rejected: live preview's purpose
  is to remove punctuation while preserving the writing.
* **Remove the prefix slot when the stars are hidden.** Rejected: the title
  would move on every caret transition between source and preview faces.

## Compliance

* `org-heading.test.ts` pins the six type sizes, their weight and shared leading.
* `live-preview.test.ts` verifies that the hidden heading prefix carries its
  heading level.
* `editor-extensions.test.ts` verifies the fixed prefix-cell width, the six
  section rules and the hover-only control glyphs.
* `OrgEditor.test.tsx` verifies that a heading title stays in place when its
  stars return and that body lines and drawers receive their section class.
* `workspace-settings.test.ts` verifies the `headingIndent` default and values.
* `SettingsSurface.test.tsx` verifies the 按层级 / 不缩进 preview and persistence.
* `OrgText.test.tsx` verifies that the reading surface and editor share the new
  heading scale.
