/**
 * Whether a key press belongs to an input method (`ADR-0287`).
 *
 * Writing Chinese means pressing Enter to commit what the candidate window is
 * showing. The browser reports that press as an ordinary `Enter`, so a box that
 * sends on Enter sends **the pinyin first and the sentence second**: every
 * capture made with an input method opened with a line of Latin letters, and
 * the sentence the user meant arrived as a second entry. Nothing about the
 * handler looks wrong — the key really is Enter — which is why the check has to
 * be here, once, and used everywhere a key means "do the thing".
 *
 * `isComposing` is the standard answer. `keyCode === 229` covers the presses
 * where it is not: Safari and some Chromium input-method paths report the
 * committing Enter with `isComposing: false`, and 229 is the code they use to
 * say "this key went to the input method" — the reading Microsoft's IMEs have
 * always produced. Both are checked, because being wrong costs a sentence.
 */

/**
 * The parts of a key event this reads.
 *
 * A DOM `KeyboardEvent` and React's synthetic event both satisfy it; React puts
 * the real event on `nativeEvent`, and that is where the flags live.
 */
export interface ComposableKeyEvent {
  /** Standard flag: a composition is in progress. */
  readonly isComposing?: boolean | undefined;
  /** The legacy code an input method reports for a key it consumed. */
  readonly keyCode?: number | undefined;
  /** React's synthetic event wraps the DOM one. */
  readonly nativeEvent?: ComposableKeyEvent | undefined;
}

/** The code an input method reports for a key it consumed. */
const IME_CONSUMED = 229;

/**
 * Whether the input method owns this press.
 *
 * A handler that acts on keys should return early when this is true: the press
 * belongs to the candidate window, and what the user is about to commit is not
 * in the field yet.
 *
 * @param event - A DOM or React key event.
 * @returns `true` when the press is the input method's rather than the page's.
 */
export const isImeComposing = (event: ComposableKeyEvent): boolean => {
  const native = event.nativeEvent ?? event;
  return native.isComposing === true || native.keyCode === IME_CONSUMED;
};
