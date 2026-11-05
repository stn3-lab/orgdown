/**
 * How a document's metadata is shown in its information margin.
 *
 * The setting does not decide whether metadata exists or whether the writing
 * surface stays clean. It only chooses the inspector's default reading:
 * structured fields where the application knows their shape, or the exact
 * source lines. The unknown parts always remain available in source form.
 */

/** The readings an information margin can open in. */
export type MetadataDisplay = 'structured' | 'source';

/** Structured fields are the default; the file remains one switch away. */
export const DEFAULT_METADATA_DISPLAY: MetadataDisplay = 'structured';

/**
 * Reads a metadata-display value from a settings file.
 *
 * @param value - Raw JSON value.
 * @returns Whether it is a supported display mode.
 */
export const isMetadataDisplay = (value: unknown): value is MetadataDisplay =>
  value === 'structured' || value === 'source';
