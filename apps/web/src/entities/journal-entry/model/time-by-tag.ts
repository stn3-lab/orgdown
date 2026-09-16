/**
 * Where recorded time went, by tag (`F-TPM-007`, `ADR-0184`).
 *
 * A clock is filed under a task in a document, and the document carries the tags
 * the user gave it — so "what did I spend this month on" is answerable from the
 * same two facts the rest of the workspace already has (`ADR-0002`: derived on
 * every read, nothing stored).
 *
 * **One rule, and it is a choice**: an interval counts under **every** tag of its
 * document. Dividing it equally between them was the other option, and it is
 * arithmetic nobody asked for — an hour spent on a note filed under #技术 and
 * #方法 is not half an hour of each, and a report that said so would be inventing
 * a number. The cost of counting it under both is that the rows do not add up to
 * the total, which is why the surface that shows them says so out loud.
 *
 * Time recorded in a document with **no tags** is not dropped either: it is the
 * answer to "how much of this is unclassified", and a report that quietly left it
 * out would make every tag look bigger than it is.
 */

import { formatClockDuration } from '@orgdown/orgdown-core';

/** The row for time whose document carries no tag at all. */
export const UNTAGGED = '未打标签';

/** One document's recorded time, and what it is filed under. */
export interface DocumentTime {
  /** Minutes recorded in it, over the range being asked about. */
  readonly minutes: number;
  /** Tag names it carries, as the workspace spells them; may be empty. */
  readonly tags: readonly string[];
}

/** One row of the report. */
export interface TaggedTime {
  /** The tag, or {@link UNTAGGED}. */
  readonly tag: string;
  /** Minutes attributed to it. */
  readonly minutes: number;
  /** How many documents those minutes came from. */
  readonly documents: number;
}

/**
 * Adds up what each tag accounts for.
 *
 * @param documents - The documents holding recorded time.
 * @param options - `limit` keeps the longest rows; the rest are dropped.
 * @returns The rows, longest first, then alphabetically.
 */
export const timeByTag = (
  documents: readonly DocumentTime[],
  options: { readonly limit?: number } = {},
): readonly TaggedTime[] => {
  const rows = new Map<string, { minutes: number; documents: number }>();
  /** Adds one document's minutes to one row. */
  const add = (tag: string, minutes: number): void => {
    const row = rows.get(tag) ?? { minutes: 0, documents: 0 };
    rows.set(tag, { minutes: row.minutes + minutes, documents: row.documents + 1 });
  };

  for (const document of documents) {
    if (document.minutes <= 0) {
      continue;
    }
    const tags = [...new Set(document.tags)];
    if (tags.length === 0) {
      add(UNTAGGED, document.minutes);
      continue;
    }
    for (const tag of tags) {
      add(tag, document.minutes);
    }
  }

  const sorted = [...rows.entries()]
    .map(([tag, row]): TaggedTime => ({ tag, minutes: row.minutes, documents: row.documents }))
    .sort((left, right) =>
      right.minutes === left.minutes
        ? left.tag.localeCompare(right.tag)
        : right.minutes - left.minutes,
    );
  return options.limit === undefined ? sorted : sorted.slice(0, options.limit);
};

/**
 * The tag report as a spreadsheet (`F-TPM-007`, `ADR-0210`).
 *
 * The same rows the calendar's sidebar lists, in the same order, with one thing
 * a CSV cannot carry and has to say anyway: **an interval counts under every tag
 * of its document**, so the rows do not add up to the period. A total row would
 * be the one number in the file that is wrong, and a prose line above the header
 * would make the file unreadable to anything that parses it — so the rule is in
 * the column's own name, where a person reading the sheet meets it and a parser
 * treats it as a string like any other.
 *
 * The period is not in the file either: the name says it
 * (`orgdown-time-by-tag-2026-09.csv`), and the grid behind the export says the
 * period's own total.
 *
 * @param rows - The rows {@link timeByTag} produced.
 * @returns The file's text, ready to download.
 */
export const timeByTagCsv = (rows: readonly TaggedTime[]): string => {
  /** One cell, quoted when it has to be. */
  const cell = (value: string): string =>
    /[",\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value;
  const header = '标签,分钟（一条记录带多个标签时，会算在每个标签下）,时长,文档数';

  return `\uFEFF${[
    header,
    ...rows.map((row) =>
      [cell(row.tag), String(row.minutes), formatClockDuration(row.minutes), String(row.documents)].join(','),
    ),
  ].join('\n')}\n`;
};
