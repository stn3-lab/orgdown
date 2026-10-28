import type { EditorView } from '@codemirror/view';

/**
 * What stands for a folded section (`ADR-0054`).
 *
 * CodeMirror's own placeholder is a `…` in a `#eee` box with a `#ddd` border —
 * a light-mode chip that reads as a bright pill on a black page. This is the
 * same idea in the interface's own materials: the grouped-background fill and
 * the secondary ink the rest of the app uses for "there is something here
 * rather than text", a size smaller than the writing around it, and a hover that
 * says the chip is the way back.
 *
 * The click action is CodeMirror's, handed in rather than reimplemented: it
 * finds the fold under the pointer and removes it, and a second copy of that
 * rule is a second way to get unfolding wrong.
 *
 * @param _view - The editor; unused, because the chip looks the same wherever
 *   it lands. The parameter is part of CodeMirror's contract.
 * @param onclick - CodeMirror's unfold action, wired to a click on the chip.
 * @returns The element.
 */
export const foldChip = (_view: EditorView, onclick: (event: Event) => void): HTMLElement => {
  const chip = document.createElement('span');
  chip.className =
    'cm-org-fold-chip mx-0.5 cursor-pointer rounded-[3px] bg-bg-ui px-1.5 text-small ' +
    'text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary';
  chip.textContent = '…';
  // Screen readers get the state and the way out; the visual is a chip.
  chip.setAttribute('aria-label', '已折叠');
  chip.title = '展开';
  chip.addEventListener('click', onclick);
  return chip;
};
