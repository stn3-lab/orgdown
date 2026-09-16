/**
 * Finding the transcript of a recording inside its entry.
 *
 * The transcript is plain text in the entry (`append-transcript.ts`), which is
 * what makes it searchable and editable. This is the other direction: given the
 * entry and a recording, find the words that belong to it, so the player can
 * offer them as captions.
 */

/** The label the transcript is written under. */
const TRANSCRIPT_PREFIX = '转写：';

/**
 * Reads the transcript written under a recording's link.
 *
 * @param content - Entry content.
 * @param path - Workspace-relative path of the recording.
 * @returns The transcript text, or `null` when there is none.
 */
export const transcriptIn = (content: string, path: string): string | null => {
  const lines = content.split('\n');
  const target = `[[file:${path}`;
  const linkIndex = lines.findIndex((line) => {
    const at = line.indexOf(target);
    return at >= 0 && line[at + target.length] === ']';
  });
  if (linkIndex < 0) {
    return null;
  }

  /*
   * The line right after the link: anything further away belongs to something
   * else the user wrote, and claiming it as a transcript would be putting words
   * in their mouth.
   */
  const next = lines[linkIndex + 1]?.trim() ?? '';
  if (!next.startsWith(TRANSCRIPT_PREFIX)) {
    return null;
  }

  const text = next.slice(TRANSCRIPT_PREFIX.length).trim();
  return text === '' ? null : text;
};

/**
 * Renders a transcript as a WebVTT caption track.
 *
 * One cue covering the whole recording: the transcript has no timings, and
 * inventing them from a wall of text would be fiction. A single cue is honest —
 * it says what is being said, for as long as the recording runs.
 *
 * @param transcript - Transcript text.
 * @returns A WebVTT document.
 */
export const buildCaptionsVtt = (transcript: string): string => {
  const cue = transcript
    // A newline would end the cue, and `-->` would look like a second timing.
    .replace(/-->/g, '—')
    .replace(/\s*\n\s*/g, ' ')
    .trim();

  return `WEBVTT\n\n00:00:00.000 --> 99:59:59.000\n${cue}\n`;
};
