/**
 * The sources a written note came from (`F-IA-003`, `F-IA-007`).
 *
 * A note that an agent helped write is a claim somebody will want to check, so
 * it ends with the documents it was given, as ordinary `orgdown://` links. That
 * is also what puts the note into the link graph instead of beside it
 * (`F-OE-009`): the sources' backlink lists gain this note, and the note's own
 * reference list gains them.
 *
 * One renderer rather than two, because the answer flow and the consolidation
 * flow write the same section under the same heading, and two renderers would
 * drift into two formats for one idea.
 */

/** Heading the sources sit under. */
export const SOURCES_HEADING = '来源：';

/** One document a note was built from. */
export interface NoteSource {
  /** `orgdown://` reference, or `null` when the source is not addressable. */
  readonly reference: string | null;
  /** What a reader recognises it by: a title, or a date and time. */
  readonly label: string;
}

/**
 * Renders the sources of a note.
 *
 * @param sources - Documents the note was built from, in the order they appear.
 * @returns The section, as Org text.
 */
export const sourcesSection = (sources: readonly NoteSource[]): string =>
  [
    SOURCES_HEADING,
    ...sources.map((source) =>
      source.reference === null ? `- ${source.label}` : `- [[${source.reference}][${source.label}]]`,
    ),
  ].join('\n');

/**
 * Appends the sources to a document the application is about to keep.
 *
 * Every path that turns material into a file ends here, because the rule is the
 * same one (`ADR-0027`): the sources are written by the program from the
 * documents it actually sent, and a document with no trail is a claim nobody can
 * check. Three writers went through three copies of this before it was one
 * function — the note built from a selection, the answer kept as a note, and the
 * draft the chat writes — and the third one had quietly omitted it.
 *
 * A body that already carries a section keeps it: the agent is asked not to write
 * one, and a model that wrote one anyway must not end up with two.
 *
 * @param body - The document as it was written.
 * @param sources - Documents it was built from, in the order they were sent.
 * @returns The body with its sources, one blank line above them.
 */
export const withSources = (body: string, sources: readonly NoteSource[]): string => {
  const text = body.trim();
  if (sources.length === 0 || sourcesInBody(text).length > 0) {
    return text;
  }
  return text === '' ? sourcesSection(sources) : `${text}\n\n${sourcesSection(sources)}`;
};

/** Longest title a note may be given, so a paragraph cannot become a file name. */
const MAX_TITLE_LENGTH = 60;

/** One list item that is a link: `- [[reference][label]]`. */
const LINK_ITEM = /^[-*+]\s+\[\[([^\]]+)\](?:\[([^\]]*)\])?\]\s*$/u;

/** One list item that is not: `- label`. */
const PLAIN_ITEM = /^[-*+]\s+(.+)$/u;

/**
 * Reads the sources back out of a note's body.
 *
 * The counterpart of {@link sourcesSection}: the section is written by the
 * application when it assembles a document, and read by the note page so the
 * reader can walk back to the material. Only the list directly under the
 * heading counts — a `来源：` mentioned in prose is prose.
 *
 * @param body - Note body, as stored.
 * @returns The sources in the order they were written; empty when there is no
 *   section.
 */
export const sourcesInBody = (body: string): readonly NoteSource[] => {
  const lines = body.split('\n');
  const heading = lines.findIndex((line) => line.trim() === SOURCES_HEADING);
  if (heading === -1) {
    return [];
  }

  const sources: NoteSource[] = [];
  for (const line of lines.slice(heading + 1)) {
    const trimmed = line.trim();
    if (trimmed === '') {
      break;
    }

    const link = LINK_ITEM.exec(trimmed);
    if (link !== null) {
      const reference = link[1] as string;
      const label = (link[2] ?? '').trim();
      sources.push({ reference, label: label === '' ? reference : label });
      continue;
    }

    const plain = PLAIN_ITEM.exec(trimmed);
    if (plain === null) {
      break;
    }
    sources.push({ reference: null, label: (plain[1] as string).trim() });
  }

  return sources;
};

/**
 * Cuts a title to something a file name can hold.
 *
 * @param text - Candidate title.
 * @returns One line, trimmed and capped.
 */
export const noteTitleOf = (text: string): string => {
  const single = text.replace(/\s+/g, ' ').trim();
  return single.length <= MAX_TITLE_LENGTH ? single : `${single.slice(0, MAX_TITLE_LENGTH - 1)}…`;
};
