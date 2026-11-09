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
