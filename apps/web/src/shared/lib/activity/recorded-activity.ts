/**
 * The machine's record, read back (`F-TPM-007` US4, `ADR-0152`).
 *
 * The shell writes `.orgdown/activity/<day>.jsonl` while the workspace asked for
 * it; this module turns that file into the stretches worth offering, and knows
 * the two rules that decide what "worth offering" means:
 *
 * * **a stretch something already accounts for is not offered again** — if a
 *   `CLOCK:` line already covers that time, the day is answered, and the raw
 *   record is not a second opinion about it;
 * * **"not this one" is remembered**, in a file beside the record, because a
 *   list that forgets a decision is a list that asks the same question every time
 *   it is opened.
 *
 * Nothing here writes into the workspace's own text: what the user confirms is
 * written by the clock writers, which is where a `CLOCK:` line has always come
 * from (`ADR-0028`).
 */

import {
  ACTIVITY_KEEP_DAYS,
  activityFileOf,
  parseActivitySample,
  recordedSegments,
  type ActivitySegment,
} from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';

/** Where the stretches somebody set aside are remembered, beside the record. */
export const DISMISSED_ACTIVITY_FILE = '.orgdown/activity/dismissed.json';

/** One stretch of time a `CLOCK:` line already accounts for. */
export interface ClockedRange {
  /** When it started. */
  readonly startedAt: Date;
  /** When it stopped, or `null` while it is still running. */
  readonly endedAt: Date | null;
}

/** What one day's record has to say. */
export interface RecordedDay {
  /** Whether there is a raw record for this day at all. */
  readonly recorded: boolean;
  /** The stretches worth offering, longest first. */
  readonly segments: readonly ActivitySegment[];
}

/**
 * Reads the dismissals the user has already made.
 *
 * Tolerant, like every other derived file: a missing or broken one means "nobody
 * has set anything aside", which is the safe reading — the worst it can do is
 * offer a stretch again.
 *
 * @param text - Raw file contents, or `null` when there is none.
 * @returns Segment keys, with when they were set aside.
 */
export const parseDismissals = (text: string | null): ReadonlyMap<string, string> => {
  if (text === null) {
    return new Map();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new Map();
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return new Map();
  }

  const dismissed = (parsed as { readonly dismissed?: unknown }).dismissed;
  if (typeof dismissed !== 'object' || dismissed === null) {
    return new Map();
  }

  const keys = new Map<string, string>();
  for (const [key, at] of Object.entries(dismissed as Record<string, unknown>)) {
    if (typeof at === 'string' && at !== '') {
      keys.set(key, at);
    }
  }
  return keys;
};

/** Forgets dismissals older than the window the raw record itself is kept for. */
const withoutExpired = (
  dismissed: ReadonlyMap<string, string>,
  now: Date,
): Record<string, string> => {
  const cutoff = now.getTime() - ACTIVITY_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const kept: Record<string, string> = {};
  for (const [key, at] of dismissed) {
    const moment = Date.parse(at);
    if (!Number.isNaN(moment) && moment >= cutoff) {
      kept[key] = at;
    }
  }
  return kept;
};

/**
 * Reads one day's record.
 *
 * @param storage - Workspace carrier.
 * @param options - The day to read, and the moment "now" is (the stretch still
 *   in progress runs to it).
 * @returns Whether a record exists, and the stretches it offers.
 */
export const readRecordedActivity = async (
  storage: StoragePort,
  options: { readonly day: string; readonly now: Date },
): Promise<RecordedDay> => {
  const text = await storage.readText(activityFileOf(options.day)).catch(() => null);
  if (text === null || text.trim() === '') {
    return { recorded: false, segments: [] };
  }

  const samples = text
    .split('\n')
    .map((line) => parseActivitySample(line))
    .filter((sample) => sample !== null);
  const dismissed = parseDismissals(
    await storage.readText(DISMISSED_ACTIVITY_FILE).catch(() => null),
  );

  return {
    recorded: true,
    segments: recordedSegments(samples, { now: options.now }).filter(
      (segment) => !dismissed.has(segment.key),
    ),
  };
};

/**
 * Sets one stretch aside, for good.
 *
 * Written beside the raw record rather than in the settings, because it belongs
 * to the record: a segment's key is its first sample, so forgetting the record is
 * forgetting the decision with it.
 *
 * @param storage - Workspace carrier.
 * @param options - The segment key, and when it was set aside.
 */
export const dismissRecordedSegment = async (
  storage: StoragePort,
  options: { readonly key: string; readonly now: Date },
): Promise<void> => {
  const dismissed = parseDismissals(
    await storage.readText(DISMISSED_ACTIVITY_FILE).catch(() => null),
  );
  const kept = withoutExpired(dismissed, options.now);
  kept[options.key] = options.now.toISOString();
  await storage.writeText(
    DISMISSED_ACTIVITY_FILE,
    `${JSON.stringify({ version: 1, dismissed: kept }, null, 2)}\n`,
  );
};

/**
 * The stretches nothing has accounted for yet.
 *
 * Overlap, not containment: a stretch that is half covered is half answered, and
 * offering the whole thing would invite logging the covered half twice. The rule
 * is the one `ADR-0147` wrote down for guessing an interval — the file may hold
 * two records over the same minutes, and this application does not invent a rule
 * against it — so this only decides what to *offer*, never what to accept.
 *
 * @param segments - The day's stretches.
 * @param clocked - Every clock recorded that day.
 * @param now - The moment a running clock is measured to.
 * @returns The stretches with no clock over them.
 */
export const unaccountedSegments = (
  segments: readonly ActivitySegment[],
  clocked: readonly ClockedRange[],
  now: Date,
): readonly ActivitySegment[] => {
  const ranges = clocked.map((range) => ({
    start: range.startedAt.getTime(),
    end: (range.endedAt ?? now).getTime(),
  }));

  return segments.filter((segment) => {
    const start = Date.parse(segment.start);
    const end = Date.parse(segment.end);
    return !ranges.some((range) => start < range.end && range.start < end);
  });
};

/**
 * What to call the application a stretch was spent in.
 *
 * A bundle identifier is an address, not a name: `com.apple.dt.Xcode` reads as
 * "Xcode" to the person who was using it, and the window title — when the
 * platform gives one for free — says even more. Nothing is invented when neither
 * is there: "没有认出来的应用" is the honest answer, and it is also the one that
 * tells the reader why the row has no name.
 *
 * @param segment - The stretch.
 * @returns A label for the row.
 */
export const appLabelOf = (segment: ActivitySegment): string => {
  if (segment.windowTitle !== null && segment.windowTitle.trim() !== '') {
    return segment.windowTitle.trim();
  }
  if (segment.app === null || segment.app.trim() === '') {
    return '没有认出来的应用';
  }
  const parts = segment.app.split(/[./]/u).filter((part) => part !== '');
  return parts[parts.length - 1] ?? segment.app;
};

/**
 * What the settings row says about today.
 *
 * The switch is the one setting in the application whose effect happens while
 * nobody is looking, so the row has to answer "is it doing anything right now"
 * rather than only carry a checkbox (`F-TPM-007` AC-US4.1). The answer is read
 * from the record itself: a file that exists is proof, and "nothing yet" is said
 * plainly rather than dressed up as success.
 *
 * @param day - Today's record, as read.
 * @param options - Whether the switch is on.
 * @returns One sentence.
 */
export const describeRecordedDay = (
  day: RecordedDay,
  options: { readonly enabled: boolean },
): string => {
  if (!options.enabled) {
    return '现在是关着的：窗口里不会记录任何东西。';
  }
  if (!day.recorded) {
    return '今天还没有记录。桌面应用开着的时候才会记。';
  }
  if (day.segments.length === 0) {
    return '今天还没有记下成段的时段。';
  }

  const latest = [...day.segments].sort((left, right) => Date.parse(left.end) - Date.parse(right.end))[0];
  if (latest === undefined) {
    return '今天还没有记下成段的时段。';
  }
  return `今天已记下 ${String(day.segments.length)} 段，最近一段 ${formatTimeOfDay(latest.start)}–${formatTimeOfDay(latest.end)}（${appLabelOf(latest)}）。`;
};
