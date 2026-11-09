import { gutterLineClass } from './gutter-line';

/**
 * The handle a block is dragged by (`F-CI-003` US3, `ADR-0094`).
 *
 * It sits in the margin the fold chevron already uses, to the left of it, and
 * is drawn the same way: a glyph in `currentColor` that the theme reveals while
 * the pointer is in the gutter (`ADR-0054`). Six dots rather than an arrow,
 * because this one is not pressed — it is *held* — and that is the shape every
 * interface that drags a block with the mouse has settled on.
 *
 * It carries no role and no tab stop on purpose: a keyboard cannot drag, and
 * the keyboard path to the same edit is the move keymap
 * (`Mod-Shift-ArrowUp`/`ArrowDown`), which `editor-extensions.ts` already binds
 * over the same core functions. A button that does nothing when pressed would
 * be worse than a handle nobody can tab to.
 */

/**
 * Two columns of three dots.
 *
 * Written as a constant string rather than built node by node: it is the shape
 * of the glyph, there is nothing in it to interpolate, and an SVG in a string is
 * readable in a way that twelve `setAttribute` calls are not.
 */
const GRIP =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">' +
  '<g fill="currentColor">' +
  '<circle cx="6" cy="4.4" r="1.15"/><circle cx="10" cy="4.4" r="1.15"/>' +
  '<circle cx="6" cy="8" r="1.15"/><circle cx="10" cy="8" r="1.15"/>' +
  '<circle cx="6" cy="11.6" r="1.15"/><circle cx="10" cy="11.6" r="1.15"/>' +
  '</g></svg>';

/**
 * The element CodeMirror puts in the block gutter.
 *
 * @param line - The source line, used to align the marker with its first row.
 * @param gapBefore - Whether the heading line received its fallback top gap.
 * @returns The marker element.
 */
export const blockGrip = (line = '', gapBefore = false): HTMLElement => {
  const marker = document.createElement('span');
  marker.className = ['cm-org-grip', gutterLineClass(line, gapBefore)].join(' ');
  marker.setAttribute('aria-hidden', 'true');
  marker.title = '拖动';
  marker.innerHTML = GRIP;
  return marker;
};
