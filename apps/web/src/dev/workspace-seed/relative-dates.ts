/**
 * Moves the demo workspace's dates so its newest day is today.
 *
 * The fixtures are committed files with the dates they were written on, and a
 * demo that always opens on a day three weeks past reads as an empty shell:
 * "今天 · 0 条", a week card at zero, and every record greyed out as old. The
 * dataset's job is to look like a week somebody actually had
 * (`docs/guides/dev-datasets.md`), and "actually had" means "this week".
 *
 * Only structure moves: the day in a journal path, the file's `#+TITLE:`, a
 * day headline and its weekday, `:CREATED:`/`:UPDATED:`, and every Org stamp
 * (`<…>` and `[…]`), including planning lines. An entry's `:ID:` and the links
 * that point at it are left exactly as written — an identifier is not a date,
 * and rewriting one would break every reference to the entry.
 *
 * The shift is applied when the dataset is seeded, not to the files on disk:
 * the same folder is opened by hand and by the VS Code extension, and those
 * readers should see what the repository contains.
 */

import { addDays, daysBetween, dateOf } from '@/shared/lib/date/day-arithmetic';
import type { WorkspaceDataset } from './dataset';

const LONG_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * The weekday name a shifted day should carry.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @param short - Whether to return Org's three-letter spelling.
 * @returns The English weekday.
 */
const weekdayOf = (day: string, short: boolean): string => {
  const index = dateOf(day).getDay();
  return short ? SHORT_WEEKDAYS[index] : LONG_WEEKDAYS[index];
};

/**
 * The newest day the dataset's journal holds.
 *
 * Journal paths are the only dates the dataset *names* rather than writes in
 * prose, which makes them the stable anchor for the whole shift.
 *
 * @param dataset - The dataset to read.
 * @returns `YYYY-MM-DD`, or `null` when it has no journal.
 */
const newestJournalDay = (dataset: WorkspaceDataset): string | null => {
  let newest: string | null = null;
  for (const file of dataset.files) {
    const match = /^journal\/\d{4}\/(\d{4}-\d{2}-\d{2})\.org$/u.exec(file.path);
    if (match !== null && (newest === null || match[1]! > newest)) {
      newest = match[1]!;
    }
  }
  return newest;
};

/**
 * Moves the date inside a journal path, including its year folder.
 *
 * @param path - Workspace-relative path.
 * @param offset - Days to add.
 * @returns The path at its new day.
 */
const shiftPath = (path: string, offset: number): string =>
  path.replace(
    /^journal\/(\d{4})\/(\d{4}-\d{2}-\d{2})\.org$/u,
    (_whole, _year: string, day: string) => {
      const moved = addDays(day, offset);
      return `journal/${moved.slice(0, 4)}/${moved}.org`;
    },
  );

/**
 * Moves every structural date in one file's text.
 *
 * @param text - The file's contents.
 * @param offset - Days to add.
 * @returns The contents with its dates moved.
 */
const shiftText = (text: string, offset: number): string => {
  const move = (day: string): string => addDays(day, offset);

  return (
    text
      // `#+TITLE: 2026-09-14` names the day the bucket covers.
      .replace(/^#\+TITLE: (\d{4}-\d{2}-\d{2})$/gmu, (_whole, day: string) => {
        return `#+TITLE: ${move(day)}`;
      })
      // A day headline, with its weekday when the file spells one out.
      .replace(
        /^(\*+ )(\d{4}-\d{2}-\d{2})(?: ([A-Za-z]+))?/gmu,
        (_whole, stars: string, day: string, weekday: string | undefined) => {
          if (weekday === undefined) {
            return `${stars}${move(day)}`;
          }
          return `${stars}${move(day)} ${weekdayOf(move(day), false)}`;
        },
      )
      // `:CREATED:` and `:UPDATED:` are instants; their clock is left alone.
      .replace(
        /(:(?:CREATED|UPDATED):\s*)(\d{4}-\d{2}-\d{2})/gu,
        (_whole, lead: string, day: string) => `${lead}${move(day)}`,
      )
      // Org stamps, active and inactive, including planning lines.
      .replace(
        /([<[])(\d{4}-\d{2}-\d{2})(?: ([A-Za-z]{3}))?/gu,
        (_whole, open: string, day: string, weekday: string | undefined) => {
          if (weekday === undefined) {
            return `${open}${move(day)}`;
          }
          return `${open}${move(day)} ${weekdayOf(move(day), true)}`;
        },
      )
  );
};

/**
 * Puts the demo's dates on the reader's calendar.
 *
 * A dataset with no journal, or one that already ends today, is returned
 * unchanged.
 *
 * @param dataset - The dataset to move.
 * @param today - Local day the newest journal day should become.
 * @returns The same dataset with its dates shifted.
 */
export const relativizeDemoDates = (
  dataset: WorkspaceDataset,
  today: string,
): WorkspaceDataset => {
  const anchor = newestJournalDay(dataset);
  if (anchor === null) {
    return dataset;
  }

  const offset = daysBetween(anchor, today);
  if (offset === 0) {
    return dataset;
  }

  return {
    ...dataset,
    files: dataset.files.map((file) => ({
      path: shiftPath(file.path, offset),
      text: shiftText(file.text, offset),
    })),
  };
};
