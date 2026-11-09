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
