const URL_PATTERN = /https?:\/\/[^\s<>()[\]]+/i;

/**
 * Extracts the first URL from captured text.
 *
 * Used to attach a source link to an Inbox entry (`F-CI-001` AC6). Fetching the
 * remote page title is a server-side concern and is not attempted here.
 *
 * @param text - Captured content.
 * @returns The URL, or `null` when the text contains none.
 */
export const findFirstUrl = (text: string): string | null => {
  const match = URL_PATTERN.exec(text);
  return match === null ? null : match[0].replace(/[.,;:!?]+$/, '');
};
