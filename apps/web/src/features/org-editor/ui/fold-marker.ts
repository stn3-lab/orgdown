import { gutterLineClass } from './gutter-line';

/**
 * The chevron that says a heading can be folded (`ADR-0054`, `ADR-0337`).
 *
 * CodeMirror's own marker is a `⌄`/`›` pair inside a gutter that draws its own
 * grey bar with a divider down the side of the card. That is a code editor's
 * habit, and on this page it reads as a seam: a light strip cutting the rounded
 * card it sits in, in the vocabulary of a tool rather than of the writing.
 *
 * What everyone who has solved this does instead is the same shape and a quieter
 * hand: Obsidian folds "by hovering the mouse cursor over the section you want to
 * fold, and then selecting the arrow on the left", and folded sections keep their
 * arrow whether or not you hover (R44); VS Code puts the icons on a gutter you
 * move the mouse over (R45). The chevron here is drawn in `currentColor` so the
 * theme decides its colour, and the two classes it carries are what the editor's
 * theme uses to reveal it and to rotate it.
 */

/**
 * A right-pointing chevron, which is also a down-pointing one rotated a quarter
 * turn — the rotation is a theme rule, so the two states cannot drift apart.
 *
 * Written as a constant string rather than built node by node: it is the shape
 * of the icon, there is nothing in it to interpolate, and an SVG in a string is
 * readable in a way that twelve `setAttribute` calls are not.
 */
const CHEVRON =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">' +
  '<path d="M6.2 3.6 10.4 8l-4.2 4.4" fill="none" stroke="currentColor" ' +
  'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * The element CodeMirror puts in the fold gutter.
 *
 * `role="button"` because that is what it is: the gutter answers a click by
 * folding the line. It is deliberately not in the tab order — CodeMirror's
 * gutter is not reachable by keyboard, and the keyboard path to folding is the
 * fold keymap (`Cmd-Alt-[` and friends) that `folding.ts` already installs.
 *
 * @param open - `true` when the line can be folded, `false` when it is folded.
 * @param kind - Whether the marker folds a heading or a source range.
 * @param sourceName - The opening source line, when the marker folds a block.
 * @param line - The source line, used to align the marker with its first row.
 * @param gapBefore - Whether the heading line received its fallback top gap.
 * @returns The marker element.
 */
export const foldMarker = (
  open: boolean,
  kind: 'heading' | 'block' = 'heading',
  sourceName?: string,
  line = '',
  gapBefore = false,
): HTMLElement => {
  const marker = document.createElement('span');
  marker.className = [
    'cm-org-fold',
    open ? 'cm-org-fold-open' : 'cm-org-fold-closed',
    gutterLineClass(line, gapBefore),
  ].join(' ');
  marker.dataset.orgFoldKind = kind;
  marker.setAttribute('role', 'button');
  marker.tabIndex = -1;
  const action = open ? '折叠' : '展开';
  const label = sourceName === undefined ? action : `${action} ${sourceName}`;
  marker.setAttribute('aria-label', label);
  marker.title = label;
  marker.innerHTML = CHEVRON;
  return marker;
};
