# ADR-0334: Authored Blank Lines Own Heading Rhythm

* **Status**: Accepted
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0331`
* **Scope**: `apps/web/src/features/org-editor/model/editor-extensions.ts`,
  `apps/web/src/features/org-editor/model/editor-extensions.test.ts`,
  `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx`,
  `docs/design-system.md`

## Context

Org Mode uses blank lines to separate paragraphs and other elements. Authors
also use them to give a heading visual room from the preceding section. The
editor had added a fixed `0.62em` before every heading and `1.55em` after it,
plus `0.28em` on the following line. When the source already contained a blank
line, that authored line and the CSS gap both occupied the layout. The result
was the double spacing the reader could see, not a typographic improvement.

The editor cannot remove authored blank lines: they are part of the file and
they may carry meaning. It also cannot assume every author writes a blank line
around every heading; Org recognizes a heading at the start of a line without
requiring one.

## Decision

1. Treat the Org source as the primary owner of section rhythm. A blank line
   before or after a heading is a full measured line and supplies the gap.
2. Remove the unconditional heading top and bottom padding.
3. Add a small fallback gap only on a side where the source has no blank line:
   `0.62em` before and `0.28em` after. These classes are derived from the
   current document lines, not from a second structural model.
4. Keep all fallback space as padding, never vertical margins. CodeMirror's
   height map must continue to measure the line that it paints (`ADR-0331`).
5. A property drawer remains attached to its heading; the section gap starts
   after the drawer, not between the heading and its metadata.

## Consequences

* Documents with conventional blank lines no longer receive a second
  heading-sized gap from CSS.
* Tight documents still retain a readable but bounded transition around a
  heading.
* Heading spacing now changes when the author inserts or removes a blank line,
  which is the intended WYSIWYG relationship between source and reading.
* The fallback is intentionally smaller than an authored blank line. A reader
  can distinguish authored structure from editor assistance.
* The line-decoration pass reads two adjacent source lines per visible heading,
  a constant-time lookup per heading.

## Alternatives considered

* **Remove every heading gap.** Rejected: a heading written directly against
  the previous paragraph becomes unnecessarily cramped.
* **Keep the fixed gaps and rely on authors to omit blank lines.** Rejected:
  it makes conventional Org files double-spaced and changes their meaning when
  they are exported or edited elsewhere.
* **Collapse authored blank lines in the editor.** Rejected: it changes the
  source projection and makes the file disagree with what is being written.
* **Use vertical margins for the fallback.** Rejected: CodeMirror would paint
  space that its height map does not measure.

## Compliance

* `editor-extensions.ts` adds `cm-org-heading-gap-before` and
  `cm-org-heading-gap-after` only when the adjacent source line is not blank.
* `editor-extensions.test.ts` verifies that the unconditional heading padding
  is gone and the fallback rules are bounded.
* `OrgEditor.test.tsx` verifies the class contract for both authored blank lines
  and tight source.
