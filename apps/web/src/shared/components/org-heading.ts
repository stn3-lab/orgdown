/**
 * How a heading's level is drawn — one scale, two surfaces (`ADR-0057`).
 *
 * A heading's level is carried by the size of its type once its stars are gone,
 * and it is carried the *same* way whether the note is being read or written:
 * the numbers here are what the editor's live preview has used since
 * `ADR-0044`, and the reading surface now draws from them too.
 *
 * Three deliberately separated steps down toward the body text, following
 * Craft's restrained desktop hierarchy. The weight carries more of the level
 * than the size does once the scale is this tight. Deeper Org levels keep their
 * structural meaning, but share the third visual step. The sizes are relative
 * (`em`) because the reading surface and the editor scale headings from their
 * body.
 */
export const ORG_HEADING_EM: readonly string[] = [
  '1.42em',
  '1.18em',
  '1.04em',
];

/** Number of visual steps; deeper Org headings share the last one. */
export const ORG_HEADING_LEVELS = ORG_HEADING_EM.length;

/** One weight for every heading, so size can stay quiet. */
export const ORG_HEADING_WEIGHT = 700;

/**
 * How tall a line is for its own size, on both surfaces.
 *
 * A heading scales its leading with its size, so this is a ratio rather than a
 * number of pixels. The editor sets it from this constant too: a heading that
 * was 1.32em with the body's 30.6px line box while written, and 1.32em × this
 * while read, was the same heading at two heights — the page moved when it was
 * opened for editing (`ADR-0289`).
 */
export const ORG_HEADING_LEADING = '1.529';

/** Fallback space above a heading when the source has no blank line. */
export const ORG_HEADING_GAP_BEFORE_EM = 0.62;

/** Fallback space below a heading when the next source line is body text. */
export const ORG_HEADING_GAP_AFTER_EM = 0.28;

/**
 * The classes that draw each level, written out in full.
 *
 * Tailwind builds its stylesheet by reading source files, so a computed
 * `text-[${size}]` would produce nothing at all — and the line height is stated
 * as a ratio for the same reason it is in the editor: a heading scales its own
 * leading with its own size.
 */
export const ORG_HEADING_CLASSES: readonly string[] = [
  'font-bold leading-[1.529] text-text-primary text-[1.42em]',
  'font-bold leading-[1.529] text-text-primary text-[1.18em]',
  'font-bold leading-[1.529] text-text-primary text-[1.04em]',
];

/**
 * The classes for one level.
 *
 * @param level - Heading depth from 1.
 * @returns The classes, clamped to the three visual levels Org draws differently.
 */
export const headingClassFor = (level: number): string => {
  const index = Math.min(Math.max(Math.trunc(level), 1), ORG_HEADING_CLASSES.length) - 1;
  return ORG_HEADING_CLASSES[index] as string;
};
