/**
 * Settings that are applied to the document element (`ADR-0059`).
 *
 * An attribute or a CSS variable, not a prop: the reading surface, the editor
 * and the capture box all take their size and measure from one place, so none of
 * them has to subscribe to settings to be right. The theme itself is a separate
 * concern (`shared/theme/interface-theme.ts`), which is why nothing here reads
 * it.
 */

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

/**
 * How a document's sections use horizontal space.
 *
 * Org already writes hierarchy as stars. This preference decides whether that
 * hierarchy also moves the section to the right, as Emacs' `org-indent-mode`
 * does, or whether every line stays on one axis.
 */
export type HeadingIndent = 'by-level' | 'flat';

/** Every value a settings file may hold, in the order the settings offer them. */
export const HEADING_INDENTS: readonly HeadingIndent[] = ['by-level', 'flat'];

/** One cell per heading level is the default reading shape. */
export const DEFAULT_HEADING_INDENT: HeadingIndent = 'by-level';

/**
 * Whether a stored value is an indentation mode we understand.
 *
 * @param value - Raw value, e.g. from a settings file.
 * @returns `true` when it is a supported mode.
 */
export const isHeadingIndent = (value: unknown): value is HeadingIndent =>
  typeof value === 'string' && (HEADING_INDENTS as readonly string[]).includes(value);

/**
 * Applies the chosen indentation step where every editor can read it.
 *
 * The variable is inherited, so changing it updates the line decorations in
 * every mounted CodeMirror view without remounting an editor or losing its
 * caret. The step is one body-content cell, not a fraction of each heading's
 * own font size, so hierarchy keeps the same rhythm as heading depth changes.
 *
 * @param root - The document element.
 * @param value - Whether hierarchy adds horizontal space.
 */
export const applyHeadingIndent = (root: HTMLElement, value: HeadingIndent): void => {
  root.dataset.headingIndent = value;
  root.style.setProperty(
    '--org-section-indent-step',
    value === 'flat' ? '0px' : 'var(--org-heading-prefix-cell)',
  );
};

/**
 * How the frame around an expanded Org source range is drawn.
 *
 * The frame is shared by frontmatter, drawers and delimited blocks. It is a
 * workspace preference rather than an editor-local constant so every editor in
 * the window agrees, including embedded editors in the journal.
 */
export type SourceFrameStyle = 'solid' | 'dashed';

/** Every value a settings file may hold. */
export const SOURCE_FRAME_STYLES: readonly SourceFrameStyle[] = ['dashed', 'solid'];

/** The quiet dashed frame, chosen as the product default. */
export const DEFAULT_SOURCE_FRAME_STYLE: SourceFrameStyle = 'dashed';

/**
 * Whether a stored value is a frame style we understand.
 *
 * @param value - Raw value, e.g. from a settings file.
 * @returns `true` when it is a frame style.
 */
export const isSourceFrameStyle = (value: unknown): value is SourceFrameStyle =>
  typeof value === 'string' && (SOURCE_FRAME_STYLES as readonly string[]).includes(value);

/**
 * Applies the frame style where the editor theme can read it.
 *
 * @param root - The document element.
 * @param style - Frame style to apply.
 */
export const applySourceFrameStyle = (
  root: HTMLElement,
  style: SourceFrameStyle,
): void => {
  root.dataset.sourceFrameStyle = style;
};
