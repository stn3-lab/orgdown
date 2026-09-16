/**
 * The machine's record of the day, written while the shell is open
 * (`F-TPM-007` US4, `ADR-0152`).
 *
 * The product model put this feature where it belongs: raw events land in
 * `.orgdown/activity/` beside the workspace, **only what the user confirms is
 * ever written into a file** of theirs, and it is off unless the workspace asked
 * for it. This module is the writing half — take one sample, decide whether it
 * says anything new, append it, and keep the window bounded. What a day of
 * samples *means* is `recordedSegments` in core, which the application reads.
 *
 * Two things it never does: run when nobody asked (the caller starts it, from
 * the setting), and look at anything other than what `readFrontmost` already
 * offers — the deny list included (`ADR-0012` §5).
 */

import { appendFile, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ACTIVITY_DIRECTORY,
  ACTIVITY_FILE_SUFFIX,
  ACTIVITY_IDLE_SECONDS,
  ACTIVITY_KEEP_DAYS,
  activityDayOf,
  activityDaysToPrune,
  activityFileOf,
  activitySampleLine,
  parseActivitySample,
  shouldRecordSample,
  type ActivitySample,
} from '@orgdown/orgdown-core';

/** What was true at one moment: the clock, the idle count, and what was in front. */
export interface ActivityMoment {
  /** The moment the sample is taken at. */
  readonly now: Date;
  /** Seconds since the last input, from the shell's own source. */
  readonly idleSeconds: number;
  /** The application identity, or "nothing was learned", or "refused". */
  readonly front: {
    readonly facts: { readonly app: string | null; readonly windowTitle: string | null };
    readonly withheld: boolean;
  };
}

/**
 * One sample, decided from what was true.
 *
 * A withheld look records the *fact* that it was withheld and nothing else: the
 * deny list means this application may not say which application that was, and a
 * sample that wrote `app: null` without saying why would read like a probe that
 * failed. `idle` is derived here rather than asked of the caller, so the
 * threshold has one home (`ACTIVITY_IDLE_SECONDS`).
 *
 * @param moment - The clock, the idle count and what was in front.
 * @returns The sample to consider writing.
 */
export const sampleOf = (moment: ActivityMoment): ActivitySample => {
  const { facts, withheld } = moment.front;
  const title = withheld ? null : facts.windowTitle;
  return {
    at: moment.now.toISOString(),
    app: withheld ? null : facts.app,
    ...(title === null || title === '' ? {} : { windowTitle: title }),
    idle: moment.idleSeconds >= ACTIVITY_IDLE_SECONDS,
    ...(withheld ? { withheld: true } : {}),
  };
};

/**
 * The last sample already in a day's file, when there is one.
 *
 * Read from the file rather than remembered, because the shell restarts and the
 * record does not: a memory-only "last" would write a duplicate line every launch
 * and, worse, could not tell that nothing had changed since the last run.
 *
 * @param root - Workspace root.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The last sample in the file, or `null` when there is none.
 */
export const lastSampleOf = async (root: string, day: string): Promise<ActivitySample | null> => {
  const text = await readFile(join(root, activityFileOf(day)), 'utf8').catch(() => null);
  if (text === null) {
    return null;
  }

  const lines = text.split('\n');
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const sample = parseActivitySample(lines[index] ?? '');
    if (sample !== null) {
      return sample;
    }
  }
  return null;
};

/** What one tick of the recorder did, for the log. */
export interface RecordOutcome {
  /** Whether a line was appended. */
  readonly written: boolean;
  /** The file it went into, workspace-relative. */
  readonly file: string;
  /** How many older days were deleted. */
  readonly pruned: number;
}

/** Options for {@link recordActivity}. */
export interface RecordOptions {
  /** How many days of raw samples to keep. */
  readonly keepDays?: number;
  /** Whether to look for days to delete on this tick. */
  readonly prune?: boolean;
}

/**
 * Appends one sample, when it says something new, and prunes when asked.
 *
 * The write is an append of one line, so a crash costs at most the line being
 * written — the day up to the tear is still readable (`parseActivitySample`
 * tolerates it).
 *
 * @param root - Workspace root.
 * @param sample - The sample to consider.
 * @param options - Retention, and whether to prune now.
 * @returns What happened, for the caller's log.
 */
export const recordActivity = async (
  root: string,
  sample: ActivitySample,
  options: RecordOptions = {},
): Promise<RecordOutcome> => {
  const day = activityDayOf(new Date(sample.at));
  const file = activityFileOf(day);
  const last = await lastSampleOf(root, day);

  const written = shouldRecordSample(last, sample);
  if (written) {
    await mkdir(join(root, ACTIVITY_DIRECTORY), { recursive: true });
    await appendFile(join(root, file), activitySampleLine(sample), 'utf8');
  }

  const pruned = options.prune === true ? await pruneActivity(root, day, options.keepDays) : 0;
  return { written, file, pruned };
};

/**
 * Deletes the days past the window.
 *
 * Deleting is the part that can lose something, so it is decided by a rule that
 * only recognises day names (`activityDaysToPrune`) and the files are removed one
 * by one, named exactly as they were found.
 *
 * @param root - Workspace root.
 * @param today - Today, `YYYY-MM-DD`.
 * @param keepDays - How many days back to keep, today included.
 * @returns How many files were deleted.
 */
export const pruneActivity = async (
  root: string,
  today: string,
  keepDays: number = ACTIVITY_KEEP_DAYS,
): Promise<number> => {
  const directory = join(root, ACTIVITY_DIRECTORY);
  const entries = await readdir(directory).catch(() => null);
  if (entries === null) {
    return 0;
  }

  const days = entries
    .filter((name) => name.endsWith(ACTIVITY_FILE_SUFFIX))
    .map((name) => name.slice(0, -ACTIVITY_FILE_SUFFIX.length));

  let removed = 0;
  for (const day of activityDaysToPrune(days, today, keepDays)) {
    await rm(join(directory, `${day}${ACTIVITY_FILE_SUFFIX}`), { force: true });
    removed += 1;
  }
  return removed;
};
