/**
 * The journal as a book (`F-OI-001` US-OI-001.2, `ADR-0154`).
 *
 * The other book this package writes is a library of notes (`ADR-0101`): one
 * chapter per note, in the order the caller gives them. This one is a **diary**:
 * one chapter per day, in the order the days happened.
 *
 * That difference is the whole decision. A journal is read on screen newest
 * first — the waterfall is what just happened (`ADR-0007`) — and a book is read
 * from the beginning, so its chapters run oldest first. Everything else follows
 * the rules the other exports already use: a day heading is the same words the
 * screen uses (`formatJournalDay`), and an entry's text is the entry's own text,
 * rendered by the same Org renderer the HTML export uses.
 */

import { formatJournalDay } from './dates.ts';
import { exportBookToEpub, type BookChapter, type EpubOptions } from './epub.ts';
import type { ExportBundle } from './bundle.ts';

/**
 * A day as a title rather than as a heading: `2026年9月1日`, without the weekday.
 *
 * The weekday belongs on a day heading inside the text — it is how the screen
 * says "this was a Monday" — and a book's title page is not the place for it.
 */
const titleDay = (day: string): string => formatJournalDay(day).replace(/ 周.$/u, '');

/**
 * What the book is called.
 *
 * `日记` plus the range it covers, when there is one: a book that a person keeps
 * has to say which stretch of their life it is, and the shelf it lands on will
 * have several. Read from the entries themselves rather than from a clock, so
 * the same journal exports to the same bytes (`ADR-0085`).
 *
 * @param bundle - What the page is exporting.
 * @returns The title.
 */
export const journalBookTitle = (bundle: ExportBundle): string => {
  const days = [...new Set(bundle.entries.map((entry) => entry.day))].sort();
  const [first] = days;
  const last = days[days.length - 1];
  if (first === undefined || last === undefined) {
    return '日记';
  }
  return first === last ? `日记 · ${titleDay(first)}` : `日记 · ${titleDay(first)} – ${titleDay(last)}`;
};

/**
 * The chapters of a journal: one per day, oldest first, then the notes.
 *
 * The notes are chapters of their own because a search can put them in the same
 * export (`exportToMarkdown` does the same), and a book that silently dropped
 * half of what was on screen would be a book about something else.
 *
 * @param bundle - Entries and notes to render, in the order they appear.
 * @returns The chapters, in reading order.
 */
export const journalBookChapters = (bundle: ExportBundle): readonly BookChapter[] => {
  const byDay = new Map<string, string[]>();
  for (const entry of bundle.entries) {
    const day = byDay.get(entry.day);
    if (day === undefined) {
      byDay.set(entry.day, [entry.content]);
      continue;
    }
    day.push(entry.content);
  }

  const chapters: BookChapter[] = [...byDay.keys()]
    .sort()
    .map((day) => ({
      title: formatJournalDay(day),
      /*
       * One blank line between entries, because that is what separates two
       * entries in every other rendering of the same text: a day of ten
       * captures is ten paragraphs, not one.
       */
      body: (byDay.get(day) ?? []).join('\n\n'),
    }));

  for (const note of bundle.notes) {
    chapters.push({ title: note.title, body: note.body });
  }
  return chapters;
};

/**
 * Writes what is on screen as one EPUB.
 *
 * @param bundle - Entries and notes to render.
 * @param options - Language, modification time, attachments and highlighting,
 *   passed straight to {@link exportBookToEpub}.
 * @returns The `.epub` bytes.
 */
export const exportJournalToEpub = async (
  bundle: ExportBundle,
  options: EpubOptions = {},
): Promise<Uint8Array> =>
  exportBookToEpub(
    { title: journalBookTitle(bundle), chapters: journalBookChapters(bundle) },
    options,
  );
