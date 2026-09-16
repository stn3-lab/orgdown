/**
 * Turning several entries into one note (`F-IA-007` multi-block context).
 *
 * A journal fills up with fragments and a subject ends up spread over a dozen
 * of them. Consolidating is the other direction: hand the fragments to the
 * user's own agent, get one document back, and keep it as a note that says
 * where it came from.
 *
 * Two rules are the application's, not the agent's:
 *
 * * **the sources are written here**, from the entries that were actually sent,
 *   so a note cannot cite something it was not given;
 * * **nothing is deleted**: consolidating adds a note, and the entries it came
 *   from stay where they are. A second brain that removes the raw material when
 *   it files it is one nobody dares file into.
 */

import { noteTitleOf, withSources, type NoteSource } from '@/shared/lib/org/note-sources';
import { extractProposedRewrite } from './proposed-rewrite';

/** A note built out of entries. */
export interface ConsolidatedNote {
  readonly title: string;
  readonly body: string;
}

/** A title the agent wrote as a file keyword. */
const TITLE_KEYWORD = /^#\+TITLE:\s*(.*)$/i;

/** A title the agent wrote as a heading. */
const TITLE_HEADING = /^\*+\s+(.*)$/;

/**
 * Reads the note out of an answer.
 *
 * The document is taken whole and the title is lifted out of it: `#+TITLE:`
 * when the agent wrote one (which is what the prompt asks for), a heading
 * otherwise, and the first line as a last resort. Whichever it was, the title
 * stops being a line of the note — a note whose body repeats its own title is a
 * note with a stutter.
 *
 * @param answer - The agent's answer.
 * @param sources - Entries that were sent, in the order they were selected.
 * @returns The note to write, or `null` when the agent proposed no document.
 */
export const consolidatedNoteOf = (
  answer: string,
  sources: readonly NoteSource[],
): ConsolidatedNote | null => {
  const document = extractProposedRewrite(answer);
  if (document === null) {
    return null;
  }

  const lines = document.split('\n');
  const titleIndex = lines.findIndex(
    (line) => TITLE_KEYWORD.test(line) || TITLE_HEADING.test(line),
  );
  const index = titleIndex === -1 ? lines.findIndex((line) => line.trim() !== '') : titleIndex;
  const titleLine = lines[index];
  if (titleLine === undefined) {
    return null;
  }

  const keyword = TITLE_KEYWORD.exec(titleLine);
  const heading = TITLE_HEADING.exec(titleLine);
  const title = noteTitleOf(keyword?.[1] ?? heading?.[1] ?? titleLine);
  if (title === '') {
    return null;
  }

  const rest = [...lines.slice(0, index), ...lines.slice(index + 1)].join('\n').trim();
  const body = withSources(rest, sources);

  return { title, body };
};
