import { StateEffect, StateField } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/**
 * Explicit disclosure state for inline Org source.
 *
 * Selection alone cannot represent this: an expanded block stays expanded while
 * the caret moves into the prose after it, and a blocked selection move must
 * still be able to reach a folded header. Positions are mapped through document
 * changes so typing above a block does not attach its state to another block.
 */
export interface InlineSourceExpansion {
  /** Overrides keyed by a source range's start. */
  readonly overrides: ReadonlyMap<number, boolean>;
}

/** Opens or closes one inline source range. */
const setInlineSourceExpansion = StateEffect.define<{
  readonly from: number;
  readonly expanded: boolean;
}>();

export const inlineSourceExpansion = StateField.define<InlineSourceExpansion>({
  create: () => ({ overrides: new Map() }),
  update: (value, transaction) => {
    let overrides: Map<number, boolean> | null = null;
    if (transaction.docChanged) {
      overrides = new Map();
      for (const [from, expanded] of value.overrides) {
        overrides.set(transaction.changes.mapPos(from), expanded);
      }
    }
    for (const effect of transaction.effects) {
      if (effect.is(setInlineSourceExpansion)) {
        overrides ??= new Map(value.overrides);
        overrides.set(effect.value.from, effect.value.expanded);
      }
    }
    return overrides === null ? value : { overrides };
  },
});

/**
 * Dispatches an inline source disclosure change into the editor.
 *
 * @param view - Editor that owns the source.
 * @param from - Start of the source range.
 * @param expanded - Whether its source body should be visible.
 */
export const dispatchInlineSourceExpansion = (
  view: EditorView,
  from: number,
  expanded: boolean,
): void => {
  view.dispatch({
    effects: [
      setInlineSourceExpansion.of({ from, expanded }),
      EditorView.scrollIntoView(from, { y: 'nearest' }),
    ],
    selection: { anchor: from },
  });
  view.focus();
};
