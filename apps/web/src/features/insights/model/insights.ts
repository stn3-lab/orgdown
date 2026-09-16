/**
 * What a workspace looks like from above (`F-DP-004`).
 *
 * A journal is a habit, and a habit is easier to keep when it is visible: how
 * many days in a row, which weeks went quiet, what the writing has been about.
 * All of it is derived from the same snapshot the waterfall reads
 * (ADR-0002/0007) — there is no second store of statistics to drift.
 *
 * Nothing here reads a clock: "today" is passed in, so a heatmap can be tested
 * the way it will be seen.
 */

import { advanceDay } from '@orgdown/orgdown-core';
import { buildTagTree, type TagNode } from '@orgdown/orgdown-index';

/** One day that has entries, as the repository counts them. */
export interface DayActivity {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** How many entries were written that day. */
  readonly entries: number;
  /** Characters written that day, ignoring whitespace. */
  readonly characters: number;
}

/** One square of the heatmap. */
export interface HeatCell {
  /** The day, or `null` for a square outside the range (`F-DP-004`). */
  readonly day: string | null;
  readonly entries: number;
  /** Shade, `0` for a quiet day and `4` for the busiest ones. */
  readonly level: 0 | 1 | 2 | 3 | 4;
}

/** One tag and how many documents carry it. */
export interface TagCount {
  readonly name: string;
  readonly count: number;
}

export interface InsightsInput {
  readonly days: readonly DayActivity[];
  readonly tags: readonly TagCount[];
  /** Local day the view is drawn for, `YYYY-MM-DD`. */
  readonly today: string;
  /** How many weeks the heatmap shows; defaults to {@link DEFAULT_WEEKS}. */
  readonly weeks?: number;
}

export interface Insights {
  /** Entries, days written, and characters, over the whole workspace. */
  readonly totals: {
    readonly entries: number;
    readonly days: number;
    readonly characters: number;
  };
  /** Days in a row, ending today. */
  readonly streak: number;
  /** Columns of seven days, oldest first, Monday at the top. */
  readonly weeks: readonly (readonly HeatCell[])[];
  /** A label for each column when its month differs from the one before. */
  readonly monthLabels: readonly (string | null)[];
  /** The busiest day, when there is one. */
  readonly busiest: DayActivity | null;
  /** Most-used tags, most used first. */
  readonly topTags: readonly TagCount[];
  /**
   * The whole vocabulary as a tree (`F-OE-010`).
   *
   * The flat list above answers "what do I use most"; this answers "how did I
   * group it", which is the question a namespace like `读书/技术` is asked to
   * answer and a flat list cannot.
   */
  readonly tagTree: readonly TagNode[];
}

/** How much history the heatmap shows: about five months. */
export const DEFAULT_WEEKS = 20;

/** How many tags the page lists. */
export const TOP_TAG_LIMIT = 8;

/** Shades are decided from how many entries a day holds. */
const levelOf = (entries: number): HeatCell['level'] => {
  if (entries <= 0) {
    return 0;
  }
  if (entries === 1) {
    return 1;
  }
  if (entries === 2) {
    return 2;
  }
  return entries <= 4 ? 3 : 4;
};

/** Moves a day by whole days; every day here is already well-formed. */
const shift = (day: string, days: number): string => advanceDay(day, days, 'd') ?? day;

/** The Monday of the week a day falls in, which is where a column starts. */
const mondayOf = (day: string): string => {
  // `getDay` is Sunday-based; a week that starts on Monday is a day offset of
  // six for Sunday and one less than that for every other day.
  const weekday = new Date(`${day}T00:00:00`).getDay();
  return shift(day, -((weekday + 6) % 7));
};

/** The month part of a day, as a label. */
const monthOf = (day: string): string => {
  const [, month] = day.split('-');
  return `${Number(month)}月`;
};

/**
 * Counts the days in a row that end today.
 *
 * A day that has not been written *yet* is not a broken streak: at nine in the
 * morning nobody has written today, and telling them their streak is over would
 * be both wrong and discouraging. So the count starts at today when it has
 * entries and at yesterday when it does not.
 *
 * @param days - Days that have entries.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns The number of consecutive days, `0` when neither day has entries.
 */
export const currentStreak = (days: readonly DayActivity[], today: string): number => {
  const written = new Set(days.filter((day) => day.entries > 0).map((day) => day.day));
  let cursor = written.has(today) ? today : shift(today, -1);
  let streak = 0;

  while (written.has(cursor)) {
    streak += 1;
    cursor = shift(cursor, -1);
  }

  return streak;
};

/**
 * Builds the grids, totals and ranking the page shows.
 * @param input - Days written, tags used, and the day to draw for.
 * @returns Everything the page needs, in one value.
 */
export const buildInsights = (input: InsightsInput): Insights => {
  const weeks = input.weeks ?? DEFAULT_WEEKS;
  const byDay = new Map(input.days.map((day) => [day.day, day]));
  const lastMonday = mondayOf(input.today);
  const columns: HeatCell[][] = [];
  const monthLabels: (string | null)[] = [];

  for (let column = weeks - 1; column >= 0; column -= 1) {
    const start = shift(lastMonday, -column * 7);
    const cells: HeatCell[] = [];

    for (let row = 0; row < 7; row += 1) {
      const day = shift(start, row);
      // The week is drawn whole, so the days after today are empty squares
      // rather than missing ones — a grid with a ragged edge reads as a bug.
      if (day > input.today) {
        cells.push({ day: null, entries: 0, level: 0 });
        continue;
      }
      const entries = byDay.get(day)?.entries ?? 0;
      cells.push({ day, entries, level: levelOf(entries) });
    }

    columns.push(cells);
    const previous = columns.at(-2)?.[0]?.day ?? null;
    // The first column is labelled too: a grid whose left edge has no month is
    // a grid nobody can place in time.
    monthLabels.push(
      previous === null || monthOf(previous) !== monthOf(start) ? monthOf(start) : null,
    );
  }

  const written = input.days.filter((day) => day.entries > 0);
  const busiest = written.reduce<DayActivity | null>(
    (best, day) => (best === null || day.entries > best.entries ? day : best),
    null,
  );

  return {
    totals: {
      entries: input.days.reduce((total, day) => total + day.entries, 0),
      days: written.length,
      characters: input.days.reduce((total, day) => total + day.characters, 0),
    },
    streak: currentStreak(input.days, input.today),
    weeks: columns,
    monthLabels,
    busiest,
    topTags: [...input.tags].sort((left, right) => right.count - left.count).slice(0, TOP_TAG_LIMIT),
    tagTree: buildTagTree(
      input.tags.map((tag) => ({ name: tag.name, token: `#${tag.name}`, count: tag.count })),
    ),
  };
};
