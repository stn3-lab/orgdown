# ADR-0337: Source Blocks Have One Rounded Frame and One Disclosure

* **Status**: Accepted
* **Date**: 2026-11-08
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0048`, `ADR-0054`, `ADR-0062`, `ADR-0330`,
  `ADR-0331`, `ADR-0335`, `ADR-0336`
* **Scope**: `apps/web/src/features/document-metadata/components/*`,
  `apps/web/src/features/org-editor/model/{editor-extensions,folding}.ts`,
  `apps/web/src/features/org-editor/ui/{OrgEditor.tsx,information-widget.ts}`,
  `apps/web/src/features/org-editor/ui/EditorCommands.tsx`,
  `docs/design-system.md`, `docs/guides/ui-probes.md`

## Context

`ADR-0335` gave drawers and delimited blocks one source disclosure, but the
expanded face still used two competing visual stories. One version treated the
opening and closing markers as the top and bottom rules of a framed panel. The
next version removed the closed frame, which made the range quieter but also
made its boundary and its two source markers less legible.

Folding a complete range into one block replacement created a second problem.
The replacement owned the layout, so the opener line disappeared from
CodeMirror's line geometry. The left gutter could still be drawn beside it, but
there was no line for the marker to belong to. A block could be folded from the
gutter and then had no gutter control with which to open it again.

The product therefore needs one source vocabulary that keeps three things true
at once:

1. The opener and closer remain recognizable parts of the source.
2. The range reads as one measured CodeMirror region whose text stays aligned
   with prose.
3. The opener arrow and the left gutter expose the same disclosure state.

Frontmatter is still a distinct case. It is one leading document segment rather
than a `#+BEGIN_*` / `#+END_*` range with matching delimiters, so it cannot
invent a pair of block markers.

## Decision

1. Keep one source-disclosure model for property drawers and delimited blocks.
   A drawer starts folded and a delimited block starts expanded. The user's
   override is stored by the source range's start offset.
2. A folded source range keeps its opener as a real CodeMirror line. The native
   opener text is replaced by the shared source chip, the body is hidden, and
   the line remains available to the gutter. The full range is never replaced
   by a widget that removes that line from the editor geometry. The folded
   opener uses the expanded opener's source scale, top padding and horizontal
   origin, so its chip does not move when the range opens or closes. A folded
   preamble is the one exception in layout only: it is one replacement row, and
   its centred handle is anchored to that row's top edge so the same control
   remains at the same screen position in both faces.
3. An expanded source range is one rounded rectangular frame assembled from
   line pseudo-elements. Every frame line keeps the same measured CodeMirror
   line box; no line margin or second layout container is introduced. The frame
   overhangs the prose by the same three quarters of a rem on both sides. The
   scroller earns the right-hand room and the content gives the same amount back
   as margin, so the right rule remains visible without changing the text
   measure or any wrap point.
4. The opening chip sits on the frame's upper-left edge. The closing chip sits
   on its lower-left edge. Each chip is filled with the writing surface, and a
   surface-coloured halo extends two rems to its right, so the frame rule
   resumes only after the inline disclosure chevron. The disclosure anchor
   paints above that halo, keeping the chevron visible throughout the gap. The
   halo never moves left or vertically: the left block stays flush with the
   prose axis and its clearance cannot cover neighbouring text. The source
   words occupy a real gap in the border rather than sitting over a rule that
   remains faintly visible through translucent ink.
5. Every source chip uses the same fixed height and corner radius from the
   design tokens. This includes `:PROPERTIES:`, `#+CINDEX:`, drawer closers,
   block openers and block closers. Different source meanings may use different
   ink, but they do not change the chip's physical size.
6. Keep the body as native CodeMirror source. The frame extends horizontally
   outside the text axis, while padding remains zero, so the first source glyph
   stays on the same vertical axis as prose.
7. A property drawer immediately follows its heading with no fallback heading
   gap. The closing marker is the last source row of the range; no artificial
   blank row or extra bottom padding is added after `:END:`.
8. The left gutter handles both heading subtrees and source-range disclosure.
   Clicking a source-range gutter marker performs exactly the same action as
   clicking the arrow beside its opener, using the same expansion state.
9. File frontmatter is a document segment, not a delimited block. Its compact
   disclosure handle is centred on the frame's top edge and opens the exact
   native preamble. The handle has an opaque base and the same half-rem
   clearance, so the top rule opens around it instead of showing through the
   bubble. No synthetic opening or closing source markers are added.
10. Single-line keywords, including `#+CINDEX:`, stay on their original source
    line as fixed-height chips. They are not moved into a heading, a paragraph,
    or the reference margin. Their metadata scope may be the nearest section or
    the document, but that semantic scope does not rewrite their source
    position. Like an expanded opener, the chip extends left by its horizontal
    padding, keeping the first source glyph on the document's text axis.
11. Use the caption scale for drawers and frontmatter, and `--text-small` for
    delimited-block bodies. A block may recede typographically without moving
    its left edge away from prose.

## Consequences

* The expanded face reads as one continuous source region with a clear
  beginning and end, without introducing a second editor.
* The folded face retains its opener line, so the gutter marker can collapse
  and reopen the range in the same place.
* The opener chip keeps one position across disclosure; opening a drawer or
  block does not make its label jump before the body appears. The preamble
  handle follows the same rule even though its folded form has no frame.
* The opener arrow and gutter are two controls over one state, not two fold
  systems that can drift apart.
* The right frame rule remains visible instead of being clipped by the reading
  column, and the top and bottom rules stop at the embedded source labels so
  their words occupy the interruption in the border.
* Property drawers no longer create an apparent empty line after `:END:` and
  stay visually attached to the heading they describe.
* Frontmatter remains honest about not being a delimited block while sharing
  the frame's material and disclosure language.
* `#+CINDEX:` keeps its exact written location. Org readers can still see that
  it was authored as a keyword line, even when its semantic scope is a section;
  its box is shifted rather than its first glyph.
* The frame and chips are part of CodeMirror's measured line geometry, so
  pointer placement, IME, selection, undo and scrolling keep one coordinate
  system (`ADR-0331`, `ADR-0332`).

## Alternatives considered

* **Replace the complete folded range with one block widget.** Rejected: it
  removes the opener line from the line geometry, loses the gutter marker and
  makes reopening a block depend on a control inside the replacement.
* **Keep only a left guide and a bottom hairline.** Rejected: it is too easy to
  lose the range boundary, and it does not give the opener and closer a clear
  place in the frame.
* **Draw a nested React panel around the source.** Rejected: it creates a
  second editing geometry beside CodeMirror.
* **Give frontmatter synthetic begin/end markers.** Rejected: frontmatter is a
  document segment, and inventing delimiters would misrepresent the file.
* **Reveal block disclosure only at the opener.** Rejected: a folded block then
  loses the one persistent left-hand control that keyboard-oriented Org users
  already use for structure.
* **Use different chip sizes for metadata and source.** Rejected: the changing
  heights make one source vocabulary look like several unrelated components.

## Compliance

* `InlineDocumentSource.test.tsx` verifies the folded opener chip, the inline
  close control, the absence of a nested textbox, and keyword source behavior.
* `OrgEditor.test.tsx` verifies the expanded opener and closing source lines,
  the inline source frame, default drawer/block states, heading/drawer
  adjacency, frontmatter without begin/end markers, and the shared line box
  used by a folded opener.
* `OrgEditor.test.tsx` also verifies that a block can be folded from the left
  gutter and reopened from the same gutter marker.
* `document-margins-probe.mjs` measures that a drawer chip keeps its position
  across disclosure, the frame's right rule remains inside the reading
  column, the preamble handle keeps one position while opening and closing, and
  the embedded chips cut an opaque gap through the frame rule.
* `folding.test.ts` verifies that heading and source-range markers share one
  disclosure state while retaining distinct accessible labels.
* `editor-extensions.test.ts` verifies the fixed source-chip height, the
  rounded frame markers, the drawer/frontmatter caption scale, the
  delimited-block `--text-small` scale, and the outward chip offset that keeps
  the first source glyph on the prose axis.
* Browser probes verify equal chip heights, zero heading-to-drawer and
  drawer-to-prose gaps, a centred frontmatter handle, and a gutter control that
  remains available after folding.
