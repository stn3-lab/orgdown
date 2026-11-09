/**
 * How a heading's level is drawn — one scale, two surfaces (`ADR-0057`).
 *
 * A heading's level is carried by the size of its type once its stars are gone,
 * and it is carried the *same* way whether the note is being read or written:
 * the numbers here are what the editor's live preview has used since
 * `ADR-0044`, and the reading surface now draws from them too.
 *
 * Six deliberately separated steps down toward the body text. The first three
 * levels carry most of the hierarchy: the title has to read as a title before a
 * reader starts parsing stars. The sizes are relative (`em`) because the
 * reading surface and the editor set their body size in different places and
 * both of them scale headings from it.
 */
export const ORG_HEADING_EM: readonly string[] = [
  '1.9em',
  '1.62em',
  '1.4em',
  '1.22em',
  '1.1em',
  '1em',
];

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

/**
 * The classes that draw each level, written out in full.
 *
 * Tailwind builds its stylesheet by reading source files, so a computed
 * `text-[${size}]` would produce nothing at all — and the line height is stated
 * as a ratio for the same reason it is in the editor: a heading scales its own
 * leading with its own size.
 */
export const ORG_HEADING_CLASSES: readonly string[] = [
  'font-semibold leading-[1.529] text-[1.9em]',
  'font-semibold leading-[1.529] text-[1.62em]',
  'font-semibold leading-[1.529] text-[1.4em]',
  'font-semibold leading-[1.529] text-[1.22em]',
  'font-semibold leading-[1.529] text-[1.1em]',
  'font-semibold leading-[1.529] text-[1em]',
];

/**
 * The classes for one level.
 *
 * @param level - Heading depth from 1.
 * @returns The classes, clamped to the six levels Org draws differently.
 */
export const headingClassFor = (level: number): string => {
  const index = Math.min(Math.max(Math.trunc(level), 1), ORG_HEADING_CLASSES.length) - 1;
  return ORG_HEADING_CLASSES[index] as string;
};
