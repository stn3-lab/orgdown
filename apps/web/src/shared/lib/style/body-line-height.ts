/**
 * Vertical padding on an ordinary editor line, in `em`.
 *
 * The editor theme and every placeholder that stands in for a body line use
 * the same value, so a loading surface cannot change the document's rhythm.
 */
export const BODY_LINE_PADDING_EM = 0.08;

/**
 * Computes the height of an ordinary body line from computed text styles.
 *
 * @param style - Computed style carrying the content font size and line height.
 * @returns The body-line height, or `null` when either value is unavailable.
 */
export const bodyLineHeightFromStyle = (
  style: Pick<CSSStyleDeclaration, 'fontSize' | 'lineHeight'>,
): number | null => {
  const lineHeight = Number.parseFloat(style.lineHeight);
  const fontSize = Number.parseFloat(style.fontSize);
  if (!Number.isFinite(lineHeight) || !Number.isFinite(fontSize)) {
    return null;
  }
  return lineHeight + fontSize * BODY_LINE_PADDING_EM * 2;
};
