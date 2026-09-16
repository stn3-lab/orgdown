// The timeline's ruler: time drawn as a scale, not as a list of what was written.
//
// The rail used to be a minimap — one mark per entry, as wide as the entry was
// long — and it answered "where am I in this text". A journal asks the other
// question too, "where am I in time", and that one is answered the way a ruler
// has always answered it: **evenly spaced graduations**, longer marks at the
// bigger units, and a mark drawn differently where there is something to read.
//
// Even spacing is the whole point, and it is what a list of entries cannot do: a
// gap in the writing has to look like a gap. Three weeks away from the journal
// are three weeks of empty ticks, and the shape of a year — a dense autumn, a
// quiet February — is visible without reading a single date.

import { addDays } from '@/shared/lib/date/day-arithmetic';

/** The least a tick needs to know about one entry. */
export interface RulerEntry {
  /** Entry identifier, which is also the anchor it scrolls to. */
  readonly id: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** The time it was captured, `HH:MM`. */
  readonly time: string;
  /** Its first line, for the preview. */
  readonly headline: string;
  /** A little more of it, for the preview. */
  readonly snippet: string;
}

/**
 * How big a graduation is.
 *
 * A ruler says which unit it is dividing by drawing the important ones longer:
 * a month and a year are still one tick each, and still evenly spaced with the
 * days — they are simply drawn so a reader can find them.
 */
export type RulerRank = 'minor' | 'month' | 'year';

/** One graduation: the days it covers, and what was written in them. */
export interface RulerTick {
  /** Stable key for rendering: the tick's first day. */
  readonly key: string;
  /** The first day it covers, `YYYY-MM-DD`. */
  readonly day: string;
  /** The last day it covers; equal to {@link day} on a one-day tick. */
  readonly endDay: string;
  /** How long the graduation is drawn. */
  readonly rank: RulerRank;
  /** How many entries were written in the days it covers. */
  readonly count: number;
  /** The entry a click scrolls to, or `null` when the days are empty. */
  readonly anchorId: string | null;
  /** Those entries, newest first, for the preview. */
  readonly entries: readonly RulerEntry[];
}

/**
 * How tall one tick's lane is, in pixels.
 *
 * Every tick — empty, written in, or the one the reader is standing on — lives in
 * a lane of this height, and the drawing inside it is what changes. That is what
 * keeps the ruler still: magnification is a `transform` inside a fixed lane, so
 * pointing at a graduation cannot push its neighbours around.
 */
export const LANE_HEIGHT = 7;

/** The fewest lanes worth drawing a scale in. */
export const MIN_LANES = 40;

/**
 * The most ticks the ruler will draw.
 *
 * A scale is read, not counted, and a thousand graduations is a smudge however
 * they are coloured: past this the step between ticks widens instead.
 */
export const MAX_TICKS = 224;

/** How many entries a preview lists before it counts the rest. */
export const PREVIEW_ENTRIES = 3;

/** Whether a day is the first of its month. */
export const isMonthStart = (day: string): boolean => day.endsWith('-01');

/** Whether a day is the first of its year. */
export const isYearStart = (day: string): boolean => day.endsWith('-01-01');

/**
 * How long a day's graduation is drawn.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The rank the ruler draws it at.
 */
export const rankOf = (day: string): RulerRank =>
  isYearStart(day) ? 'year' : isMonthStart(day) ? 'month' : 'minor';

/** A day that looks like a day. */
const isDay = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * Every day from one to the other, both included.
 * @param first - Earliest day.
 * @param last - Latest day.
 * @returns The days, oldest first.
 */
const daysBetween = (first: string, last: string): readonly string[] => {
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) {
    days.push(day);
  }
  return days;
};

/**
 * The graduations of a span, sampled evenly, with the long ones kept.
 *
 * Sampling is what makes the scale fit any span at all: a decade of days cannot
 * be drawn one day per lane in a window, so every `step`-th day is kept. The
 * months and years a reader orientates by are kept on top of that — while they
 * are structure rather than noise. A span of ten years has a hundred and twenty
 * month marks, which is not a scale any more; at that size the years are what
 * carries the shape, and the months go back to being sampled like anything else.
 *
 * @param days - The span, oldest first.
 * @param step - How many days each kept graduation stands in for.
 * @param keepMonths - Whether the first of each month is worth drawing longer.
 * @param keepYears - Whether the first of each year is.
 * @returns The days to draw, oldest first.
 */
const sample = (
  days: readonly string[],
  step: number,
  keepMonths: boolean,
  keepYears: boolean,
): readonly string[] =>
  days.filter(
    (day, index) =>
      index % step === 0 ||
      (keepYears && isYearStart(day)) ||
      (keepMonths && isMonthStart(day)),
  );

/**
 * The graduations a span can afford.
 *
 * The structure is kept while it is structure — a year of days keeps its twelve
 * month marks — and dropped when it would be noise, which is the difference
 * between a ruler and a stripe.
 *
 * @param span - Every day of the span, oldest first.
 * @param wanted - How many ticks there is room for.
 * @returns The days to draw, oldest first.
 */
const graduations = (span: readonly string[], wanted: number): readonly string[] => {
  const keepYears = span.filter(isYearStart).length <= Math.max(1, wanted / 4);
  const keepMonths = span.filter(isMonthStart).length <= Math.max(1, wanted / 2);

  let step = 1;
  let kept = sample(span, step, keepMonths, keepYears);
  while (kept.length > wanted && step < span.length) {
    step += 1;
    kept = sample(span, step, keepMonths, keepYears);
  }
  return kept;
};

/**
 * Turns the entries the page has loaded into the ruler beside them.
 *
 * The span is the first to the last day the loaded entries mention, and **every
 * day in between is drawn**, including the ones nothing happened on: that is the
 * difference between a ruler and a list, and it is the only way a week without
 * writing looks like a week without writing.
 *
 * Ticks come back in **page order** — newest first, the way the stream reads —
 * so the ruler is a mirror of the page rather than a second axis to learn.
 *
 * @param entries - The loaded entries, in the page's own order.
 * @param options - How many lanes the rail has room for.
 * @returns The ticks, newest first.
 */
export const buildRuler = (
  entries: readonly RulerEntry[],
  options: { readonly lanes: number },
): readonly RulerTick[] => {
  const dated = entries.filter((entry) => isDay(entry.day));
  if (dated.length === 0) {
    return [];
  }

  /** The entries of each day, in page order. */
  const byDay = new Map<string, RulerEntry[]>();
  for (const entry of dated) {
    const existing = byDay.get(entry.day);
    if (existing === undefined) {
      byDay.set(entry.day, [entry]);
    } else {
      existing.push(entry);
    }
  }

  const written = [...byDay.keys()].sort();
  const first = written[0] as string;
  const last = written[written.length - 1] as string;
  const span = daysBetween(first, last);

  const lanes = Math.max(MIN_LANES, Math.floor(options.lanes));
  const wanted = Math.min(lanes, MAX_TICKS);
  const kept = graduations(span, wanted);

  /**
   * The entries of a bucket, newest day first — the page's own order, so the
   * preview reads like the stream and the tick scrolls to its own top edge.
   */
  const entriesOf = (from: string, to: string): readonly RulerEntry[] => {
    const found: RulerEntry[] = [];
    for (let day = to; day >= from; day = addDays(day, -1)) {
      const dayEntries = byDay.get(day);
      if (dayEntries !== undefined) {
        found.push(...dayEntries);
      }
    }
    return found;
  };

  const ticks = kept.map((day, index): RulerTick => {
    // A graduation covers the days up to the next one, so the ruler has no
    // unaccounted days however coarsely it is sampled.
    const next = kept[index + 1];
    const endDay = next === undefined ? last : addDays(next, -1);
    const bucket = entriesOf(day, endDay);

    return {
      key: day,
      day,
      endDay,
      rank: rankOf(day),
      count: bucket.length,
      anchorId: bucket[0]?.id ?? null,
      entries: bucket,
    };
  });

  return ticks.reverse();
};

/** Where a graduation's records begin, as the ruler needs it to pick the active tick. */
export interface TickPosition {
  /** The tick's key. */
  readonly key: string;
  /** Distance from the scrollport's top edge, in pixels. */
  readonly top: number;
}

/**
 * The graduation the reader is standing on.
 *
 * The last one whose records have passed the reading line — a little way down the
 * scrollport, because the entry a reader is looking at is the one they have just
 * scrolled past, not the one clipped at the very top. When nothing has passed the
 * line yet, the top of the stream is where they are: a scale with no position
 * marked reads as broken, and the reader is always somewhere.
 *
 * @param positions - Each tick's key and the distance of its records from the top
 * edge, in page order.
 * @param readingLine - How far down the scrollport counts as "here".
 * @returns The active tick's key, or `null` when there is nothing to stand on.
 */
export const activeTickAt = (
  positions: readonly TickPosition[],
  readingLine = 120,
): string | null => {
  let active = positions[0]?.key ?? null;
  for (const position of positions) {
    if (position.top > readingLine) {
      break;
    }
    active = position.key;
  }
  return active;
};

/**
 * How many graduations a rail of this height has room for.
 *
 * The rail is the window minus its own insets (`top-24` and the same again at the
 * foot), and the ruler is drawn with one lane per graduation, so the number of
 * lanes is a fact about the window rather than about the contents: resizing the
 * window re-grains the scale instead of squeezing it into a smear.
 *
 * @param viewportHeight - Height of the window, in pixels.
 * @returns The lanes to draw, between {@link MIN_LANES} and {@link MAX_TICKS}.
 */
export const lanesFor = (viewportHeight: number): number =>
  Math.max(MIN_LANES, Math.min(MAX_TICKS, Math.floor((viewportHeight - RAIL_INSET) / LANE_HEIGHT)));

/** What the rail leaves out: `top-24` above it and the same again below. */
const RAIL_INSET = 12 * 16;
