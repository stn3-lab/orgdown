/**
 * Writes a transcript into the entry it belongs to.
 *
 * The transcript lands as plain text directly after the link to the recording,
 * because that is what it is: words the user can read, search, edit and quote.
 * Anything fancier — a properties drawer, a named block — would be a syntax the
 * rest of the file does not know yet, and the point of a transcript is that it
 * is available to every reader (`F-CI-005`).
 */

/** Where the transcript is placed, relative to its link. */
const TRANSCRIPT_PREFIX = '转写：';

/**
 * Appends a transcript under the link it belongs to.
 *
 * Idempotent by construction: a transcript already written for this file is not
 * written twice, so pressing the action again after a failure does not fill the
 * entry with copies.
 *
 * @param content - Entry content.
 * @param path - Workspace-relative path of the recording.
 * @param transcript - Text the transcriber produced.
 * @returns The new content.
 */
export const appendTranscript = (
  content: string,
  path: string,
  transcript: string,
): string => {
  const text = transcript.trim();
  if (text === '') {
    return content;
  }

  const lines = content.split('\n');
  /*
   * The link may carry a description (`[[file:…][voice.webm]]`), so the search
   * is for the target followed by the bracket that closes it — a longer path
   * that merely starts the same way is a different file.
   */
  const target = `[[file:${path}`;
  const linkIndex = lines.findIndex((line) => {
    const at = line.indexOf(target);
    return at >= 0 && line[at + target.length] === ']';
  });
  if (linkIndex < 0 || content.includes(`${TRANSCRIPT_PREFIX}${text}`)) {
    return content;
  }

  const block = `${TRANSCRIPT_PREFIX}${text}`;
  return [...lines.slice(0, linkIndex + 1), block, ...lines.slice(linkIndex + 1)].join('\n');
};
