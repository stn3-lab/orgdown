/**
 * Reads the clipboard, or admits that it could not.
 *
 * Everything about this is a failure mode handled quietly: the browser may not
 * expose the API at all, the user may have denied the permission, or the
 * clipboard may hold an image rather than text. A capture must never fail
 * because the clipboard was unavailable — it simply arrives without it
 * (`F-CI-004.5`, `ADR-0012` §5).
 */

/** The slice of `navigator.clipboard` this module uses. */
export interface ClipboardLike {
  readText(): Promise<string>;
}

/**
 * Reads text from the clipboard.
 * @param clipboard - Clipboard implementation; defaults to the browser's.
 * @returns The text, or `null` when there is none to read.
 */
export const readClipboardText = async (
  clipboard: ClipboardLike | undefined = globalThis.navigator?.clipboard,
): Promise<string | null> => {
  if (clipboard === undefined) {
    return null;
  }

  try {
    const text = await clipboard.readText();
    return text.trim() === '' ? null : text;
  } catch {
    // Denied, unavailable, or not text: the capture proceeds without it.
    return null;
  }
};
