/**
 * Folding by heading and by drawer (`F-OE-003`).
 *
 * Org's outline is the reason people fold: a heading hides its subtree, and the
 * document stays readable at a glance. CodeMirror does the folding, but *what*
 * folds is a question about Org, so the answer comes from this project's own
 * parsers rather than from a second grammar — the structural parser already
 * knows where every subtree ends (`parseOrgDocument`), and the drawer reader
 * where every `:NAME: … :END:` region ends (`findDrawers`).
 */

import { codeFolding, foldGutter, foldService } from '@codemirror/language';
import type { EditorState, Extension } from '@codemirror/state';
import { findDrawers, parseOrgDocument } from '@orgdown/orgdown-core';
import { foldChip } from '../ui/fold-chip';
import { foldMarker } from '../ui/fold-marker';
import type { EditorMarginOptions } from './editor-margin';

/**
 * Finds the subtree a heading folds.
 *
 * A heading with nothing under it folds nothing: there is no hidden text, and a
 * fold marker that does nothing is worse than none.
 *
 * @param state - Editor state.
 * @param lineStart - Start offset of the line being asked about.
 * @param lineEnd - End offset of that line.
 * @returns The range to hide, or `null` when the line is not a foldable
 *   heading.
 */
const foldOrg = (
  state: EditorState,
  lineStart: number,
  lineEnd: number,
): { readonly from: number; readonly to: number } | null => {
  const line = state.doc.lineAt(lineStart);
  const text = state.doc.toString();
  const document = parseOrgDocument(text);
  const heading = document.headings.find((candidate) => candidate.line === line.number - 1);

  if (heading !== undefined && heading.subtreeEnd > line.number) {
    const lastLine = state.doc.line(Math.min(heading.subtreeEnd, state.doc.lines));
    return lastLine.from > lineEnd ? { from: lineEnd, to: lastLine.to } : null;
  }

  /*
   * A drawer's body folds, and its `:END:` stays: a logbook that has been folded
   * should still say where it stops. An unclosed drawer folds nothing — nobody
   * knows where it ends — and neither does one with an empty body.
   */
  const drawer = findDrawers(text).find((candidate) => candidate.startLine === line.number - 1);
  if (drawer === undefined || drawer.endLine === null || drawer.endLine <= line.number) {
    return null;
  }

  const closing = state.doc.line(drawer.endLine + 1);
  return closing.from > lineEnd ? { from: lineEnd, to: closing.from } : null;
};

/**
 * Folding as the editor uses it: what folds, and the marker that says so.
 *
 * The keys (`Cmd-Alt-[` and friends) come from CodeMirror's own fold keymap and
 * are added with the rest of the editor's keybindings, so all of them are
 * declared in one place.
 *
 * The marker is ours rather than CodeMirror's default (`ADR-0054`): the shape
 * everybody uses, quiet until the pointer is over the gutter, and kept visible
 * while a section is folded — a folded section is hiding text, and that is worth
 * saying.
 *
 * The marker lives in the editor's margin, and a surface without one asks for
 * no gutter (`ADR-0121`): folding still works from the keys, but the column that
 * would push the writing sideways is not drawn.
 *
 * @param options - Whether this surface draws its margin.
 * @returns The extensions.
 */
export const orgFolding = (options: EditorMarginOptions = {}): readonly Extension[] => [
  foldService.of(foldOrg),
  ...(options.gutters === false ? [] : [foldGutter({ markerDOM: foldMarker })]),
  codeFolding({ placeholderDOM: foldChip }),
];
