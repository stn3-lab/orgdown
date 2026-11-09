/**
 * A retired setting retained so older workspace files still load.
 *
 * @deprecated Document information is always inline Org source (`ADR-0330`).
 */

/**
 * @deprecated Kept only for settings-file compatibility.
 */
export type MetadataDisplay = 'structured' | 'source';

/**
 * @deprecated Kept only for settings-file compatibility.
 */
export const DEFAULT_METADATA_DISPLAY: MetadataDisplay = 'structured';

/**
 * Reads a metadata-display value from a settings file.
 *
 * @param value - Raw JSON value.
 * @returns Whether it is a supported legacy display mode.
 * @deprecated Kept only for settings-file compatibility.
 */
export const isMetadataDisplay = (value: unknown): value is MetadataDisplay =>
  value === 'structured' || value === 'source';
