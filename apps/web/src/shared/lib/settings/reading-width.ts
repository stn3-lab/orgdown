/**
 * How wide a document is allowed to be (`ADR-0059`).
 *
 * A line of prose has a length at which it stops being comfortable to read, and
 * that length is a property of the reader rather than of the window: a wide
 * screen should not mean a two-metre line. Obsidian calls the same idea
 * "Readable line length" and caps the editor at about 700px; here it is a
 * setting with three named measures, because the measure is the one thing about
 * a writing surface people genuinely disagree about.
 */

/** The three measures, narrowest first. */
export type ReadingWidth = 'compact' | 'comfortable' | 'wide';

/** Every value a settings file may hold, for validation and for the dialog. */
export const READING_WIDTH_VALUES: readonly ReadingWidth[] = ['compact', 'comfortable', 'wide'];

/** What a workspace uses when it says nothing: the design system's column. */
export const DEFAULT_READING_WIDTH: ReadingWidth = 'comfortable';

/**
 * Whether a stored value is one we understand.
 * @param value - Raw value, e.g. from a settings file.
 * @returns `true` when it is a width.
 */
export const isReadingWidth = (value: unknown): value is ReadingWidth =>
  typeof value === 'string' && (READING_WIDTH_VALUES as readonly string[]).includes(value);

/**
 * Applies a measure to a document.
 *
 * One attribute on the document element, one variable (`--app-measure`) read by
 * the surfaces that show a document: the timeline and the note page take their
 * width from it, and a page that is not a document — a grid of cards, a board —
 * is untouched.
 *
 * @param root - The document element.
 * @param width - Measure to apply.
 */
export const applyReadingWidth = (root: HTMLElement, width: ReadingWidth): void => {
  root.dataset.readingWidth = width;
};
