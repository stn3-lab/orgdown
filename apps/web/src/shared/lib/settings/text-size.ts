/**
 * How large the text of a document is (`ADR-0059`).
 *
 * The size belongs to the workspace rather than to the device: it travels with
 * the notes, the same way the appearance does. It is deliberately *not* a
 * number the user types: three steps is a choice somebody can make without
 * thinking about pixels, and every step has to keep the type scale's rhythm
 * (`--text-content` and its line height move together, in `app/styles`).
 */

/** The three sizes, smallest first. */
export type TextSize = 'small' | 'default' | 'large';

/** Every value a settings file may hold, for validation and for the dialog. */
export const TEXT_SIZE_VALUES: readonly TextSize[] = ['small', 'default', 'large'];

/** What a workspace uses when it says nothing. */
export const DEFAULT_TEXT_SIZE: TextSize = 'default';

/**
 * Whether a stored value is one we understand.
 * @param value - Raw value, e.g. from a settings file.
 * @returns `true` when it is a size.
 */
export const isTextSize = (value: unknown): value is TextSize =>
  typeof value === 'string' && (TEXT_SIZE_VALUES as readonly string[]).includes(value);

/**
 * Applies a size to a document.
 *
 * An attribute rather than a class, and on the document element rather than on
 * a component: this is a property of the page the reader is on, and every
 * surface that draws a document — the reading view, the editor, the capture box
 * — gets it from one place instead of each subscribing to settings.
 *
 * @param root - The document element.
 * @param size - Size to apply.
 */
export const applyTextSize = (root: HTMLElement, size: TextSize): void => {
  root.dataset.textSize = size;
};
