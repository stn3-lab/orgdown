/**
 * Turning an answer into a note (`F-IA-003`).
 *
 * An answer that only exists on screen is lost the moment the page is closed,
 * and an answer saved without its sources is a claim nobody can check later.
 * So the note carries both the words and **references to the documents the
 * answer was given** — plain `orgdown://` links, which is what puts the new note
 * into the link graph instead of beside it (`F-OE-009`).
 *
 * The write itself is the user's decision; nothing here runs on its own.
 */

import { noteTitleOf, sourcesSection } from '@/shared/lib/org/note-sources';
import type { WorkspaceAnswer } from '../hooks/use-workspace-answer';

/** A note to write. */
export interface AnswerNote {
  readonly title: string;
  readonly body: string;
}

/**
 * Renders one source as a list item.
 * @param source - Source document.
 * @returns A note source, labelled with its day when it has one.
 */
const sourceOf = (source: WorkspaceAnswer['sources'][number]): {
  readonly reference: string | null;
  readonly label: string;
} => ({
  reference: source.reference ?? null,
  label: source.day === '' ? source.label : `${source.label} · ${source.day}`,
});

/**
 * Builds the note for an answer, or for the exchange that ended with one.
 *
 * A conversation is saved as a conversation: the follow-up "那第二点呢" is
 * meaningless without the answer it followed, and a note that kept only the last
 * paragraph would be a note nobody could reread. Each turn carries its own
 * sources, because the citation numbers are per exchange.
 *
 * @param turns - The exchange, oldest first.
 * @returns Title and body to write.
 */
export const answerNoteOf = (turns: readonly WorkspaceAnswer[]): AnswerNote => {
  const [first] = turns;
  if (first === undefined) {
    return { title: '', body: '' };
  }

  /*
   * A section is written only when there is something to put in it: an answer
   * the agent gave from its own knowledge has no sources, and a dangling
   * 「来源：」 heading promises material nobody can find.
   */
  const body = (answer: WorkspaceAnswer): string =>
    answer.sources.length === 0
      ? answer.text.trim()
      : [answer.text.trim(), '', sourcesSection(answer.sources.map(sourceOf))].join('\n');

  return {
    title: noteTitleOf(first.noteTitle),
    body:
      turns.length === 1
        ? body(first)
        : turns
            .flatMap((turn, index) => [
              `${index === 0 ? '' : '\n'}* ${turn.question}`,
              '',
              body(turn),
            ])
            .join('\n'),
  };
};

/**
 * The same content, as a section of an existing note (`F-IA-003`).
 *
 * Filing an answer where it belongs is the other half of keeping one: the note
 * about a subject is the place the answer about that subject should live, and a
 * new file per question is how a workspace fills up with orphans. The section
 * gets a heading, so the note's outline and its anchors pick it up like any
 * other part of the note.
 *
 * @param turns - The exchange, oldest first.
 * @returns Org text to append.
 */
export const answerSectionOf = (turns: readonly WorkspaceAnswer[]): string => {
  const note = answerNoteOf(turns);
  return note.title === '' ? '' : `* ${note.title}\n\n${note.body}`;
};
