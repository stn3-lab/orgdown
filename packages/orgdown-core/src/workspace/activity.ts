/**
 * What the machine remembers about a day (`F-TPM-007` US4, `ADR-0152`).
 *
 * The application can only tell what a person *wrote*. Everything else about a
 * day — which program was in front, when the machine was left alone — is only
 * knowable by the shell, and the product model decided what to do with it long
 * before it existed: raw events stay in `.orgdown/activity/` beside the
 * workspace, and **only the intervals the user confirms are written into a
 * file** (`product-model.md` §6, `F-TPM-007` AC-US4.3).
 *
 * This module is the one description of that record: the shape of a sample, the
 * file a day's samples go in, when a sample is worth writing, and how a day of
 * samples folds back into the stretches worth offering. The shell writes it and
 * the application reads it, so the format lives where both can import it rather
 * than in either half (`ADR-0002`: one copy of a rule).
 *
 * Two things it deliberately does not carry: the *contents* of a window, and any
 * account of what a person did inside one. A sample is an application identity,
 * a moment, and whether the machine was idle.
 */

/** Where a day's raw samples live, relative to the workspace. */
export const ACTIVITY_DIRECTORY = '.orgdown/activity';

/** One sample per line, so a half-written file is readable up to the tear. */
export const ACTIVITY_FILE_SUFFIX = '.jsonl';

/**
 * How often a sample is written even when nothing changed.
 *
 * The record has to be able to say "still the same application" and "the record
 * stopped" as different things, and only a heartbeat can: without one, an hour in
 * one program and an hour with the recorder closed look identical. Five minutes
 * costs 288 lines a day and keeps a gap meaningful.
 */
export const ACTIVITY_HEARTBEAT_MS = 5 * 60 * 1000;

/**
 * How long without input the machine counts as idle.
 *
 * Two minutes: long enough that reading a page is not "away", short enough that
 * stepping out is not recorded as work.
 */
export const ACTIVITY_IDLE_SECONDS = 120;

/**
 * How long raw samples are kept.
 *
 * The record is material for turning into text, not an archive (`ADR-0002`):
 * what a person confirms becomes a `CLOCK:` line and lives in the workspace for
 * good, and the raw log that is nobody's text yet expires.
 */
export const ACTIVITY_KEEP_DAYS = 30;

/** Runs shorter than this are not worth offering as a time record. */
export const ACTIVITY_MIN_MINUTES = 5;

/**
 * A gap longer than this means the record stopped (the application was closed,
 * the machine slept), so the stretch on either side is not one sitting.
 *
 * Three heartbeats: one missed beat is a slow tick, three is an absence.
 */
export const ACTIVITY_MAX_GAP_MINUTES = 15;

/**
 * One moment in the machine's record.
 *
 * Written as one JSON object per line. `app` is what the shell could learn about
 * the frontmost application — a bundle identifier or an executable name — and is
 * `null` when it could not learn one, which is not the same as "nothing was in
 * front" and is not treated as one.
 */
export interface ActivitySample {
  /** When it was taken, ISO 8601 with the local offset. */
  readonly at: string;
  /** Frontmost application, or `null` when nothing could be learned. */
  readonly app: string | null;
  /** Window title, only on the platforms that give one for free. */
  readonly windowTitle?: string;
  /** Whether the machine had been untouched for {@link ACTIVITY_IDLE_SECONDS}. */
  readonly idle: boolean;
  /** `true` only when the deny list refused the look (`ADR-0012` §5). */
  readonly withheld?: boolean;
}

/**
 * The local calendar day of a moment, `YYYY-MM-DD` (`ADR-0007`).
 *
 * @param at - The moment.
 * @returns The day, in the reader's own timezone.
 */
export const activityDayOf = (at: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

/**
 * The file one day's samples go in.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns Workspace-relative path.
 */
export const activityFileOf = (day: string): string =>
  `${ACTIVITY_DIRECTORY}/${day}${ACTIVITY_FILE_SUFFIX}`;

/**
 * One sample as it goes into the file.
 *
 * Absent fields are left out rather than written as `null`: the file is read by
 * people as well as by this application, and a line that carries only what was
 * learned is a line that can be trusted.
 *
 * @param sample - The sample.
 * @returns A single line, newline included.
 */
export const activitySampleLine = (sample: ActivitySample): string =>
  `${JSON.stringify({
    at: sample.at,
    app: sample.app,
    ...(sample.windowTitle === undefined || sample.windowTitle === ''
      ? {}
      : { windowTitle: sample.windowTitle }),
    idle: sample.idle === true,
    ...(sample.withheld === true ? { withheld: true } : {}),
  })}\n`;

/**
 * Reads one line back.
 *
 * Tolerant on purpose: a record written by an older version, a line truncated by
 * a crash, or a line somebody edited by hand must not stop the rest of the day
 * from being read.
 *
 * @param line - One line of the file.
 * @returns The sample, or `null` when the line is not one.
 */
export const parseActivitySample = (line: string): ActivitySample | null => {
  const trimmed = line.trim();
  if (trimmed === '') {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const record = parsed as {
    readonly at?: unknown;
    readonly app?: unknown;
    readonly windowTitle?: unknown;
    readonly idle?: unknown;
    readonly withheld?: unknown;
  };
  if (typeof record.at !== 'string' || record.at.trim() === '') {
    return null;
  }

  const app = typeof record.app === 'string' && record.app.trim() !== '' ? record.app : null;
  const title =
    typeof record.windowTitle === 'string' && record.windowTitle.trim() !== ''
      ? record.windowTitle
      : undefined;
  return {
    at: record.at,
    app,
    ...(title === undefined ? {} : { windowTitle: title }),
    idle: record.idle === true,
    ...(record.withheld === true ? { withheld: true } : {}),
  };
};

/**
 * Whether a sample says anything the last one did not.
 *
 * Change-only writing, plus a heartbeat. The alternative — a line a minute — is
 * a file that says the same thing 1,440 times, and the alternative to *that*
 * (writes only on change) cannot tell "still in Xcode" from "the application was
 * closed".
 *
 * A clock that cannot be read is written rather than dropped: losing a record
 * because the moment was strange is worse than a duplicate line.
 *
 * @param last - The last sample already in the file, or `null` when there is none.
 * @param next - The sample about to be taken.
 * @returns `true` when it should be written.
 */
export const shouldRecordSample = (last: ActivitySample | null, next: ActivitySample): boolean => {
  if (last === null) {
    return true;
  }
  if (last.app !== next.app) {
    return true;
  }
  if (last.idle !== next.idle) {
    return true;
  }
  if ((last.withheld === true) !== (next.withheld === true)) {
    return true;
  }

  const previous = Date.parse(last.at);
  const current = Date.parse(next.at);
  if (Number.isNaN(previous) || Number.isNaN(current)) {
    return true;
  }
  return current - previous >= ACTIVITY_HEARTBEAT_MS;
};

/**
 * The days worth deleting: everything older than the window, and nothing else.
 *
 * Days are `YYYY-MM-DD`, so comparing them as text is comparing them as dates —
 * and the caller passes what it found in the directory, so a name that is not a
 * day (a hand-made file, a temporary one) is never deleted by this rule.
 *
 * @param days - Day names found in the activity directory.
 * @param today - Today, `YYYY-MM-DD`.
 * @param keepDays - How many days back to keep, today included.
 * @returns The day names to delete.
 */
export const activityDaysToPrune = (
  days: readonly string[],
  today: string,
  keepDays: number = ACTIVITY_KEEP_DAYS,
): readonly string[] => {
  const cutoff = new Date(`${today}T00:00:00`);
  if (Number.isNaN(cutoff.getTime())) {
    return [];
  }
  cutoff.setDate(cutoff.getDate() - (keepDays - 1));
  const oldest = activityDayOf(cutoff);

  return days.filter((day) => /^\d{4}-\d{2}-\d{2}$/u.test(day) && day < oldest);
};

/** One stretch of a day that one application was in front for. */
export interface ActivitySegment {
  /** The application, or `null` when the record could not learn one. */
  readonly app: string | null;
  /** Window title, when the samples of this stretch carry one. */
  readonly windowTitle: string | null;
  /** Start, ISO 8601. */
  readonly start: string;
  /** End, ISO 8601 — the moment the next sample said something else. */
  readonly end: string;
  /** Whole minutes, for a list that has to read at a glance. */
  readonly minutes: number;
  /**
   * What identifies this stretch while it is still growing.
   *
   * Its first sample, which never moves: a stretch that keeps going gets a later
   * end, and a dismissal written against this key keeps meaning "not this one".
   */
  readonly key: string;
}

/** Options for {@link recordedSegments}. */
export interface RecordedSegmentOptions {
  /** The moment the day is being read at, for the stretch still in progress. */
  readonly now: Date;
  /** A longer gap means the record stopped. */
  readonly maxGapMinutes?: number;
  /** Runs shorter than this are left out. */
  readonly minMinutes?: number;
}

/**
 * Folds a day of samples into the stretches worth offering.
 *
 * What a stretch is: the same application, from one sample to the moment the
 * record says something else. Idle and withheld samples end a stretch instead of
 * joining one — a machine nobody was at is not work, and an application the deny
 * list protects is not this application's business — and they are also what make
 * the end of the stretch before them legible.
 *
 * The end of a stretch is the sample that ended it, so the stretches of a day
 * meet each other instead of leaving invented gaps between them.
 *
 * The stretch still in progress ends at `now` **only while the record is still
 * being written**: a last sample that is already older than a gap means the
 * record stopped there, and reading it to `now` would credit an afternoon the
 * machine was not even running for.
 *
 * @param samples - The day's samples, in any order.
 * @param options - What counts as a stretch, and when "now" is.
 * @returns The stretches, longest first, empty when there are none.
 */
export const recordedSegments = (
  samples: readonly ActivitySample[],
  options: RecordedSegmentOptions,
): readonly ActivitySegment[] => {
  const maxGap = (options.maxGapMinutes ?? ACTIVITY_MAX_GAP_MINUTES) * 60_000;
  const minMinutes = options.minMinutes ?? ACTIVITY_MIN_MINUTES;
  const ordered = [...samples].sort((left, right) => Date.parse(left.at) - Date.parse(right.at));

  const segments: ActivitySegment[] = [];
  let open: { app: string | null; windowTitle: string | null; start: number; at: number } | null =
    null;

  /** Closes the open stretch at a moment, keeping it when it lasted long enough. */
  const close = (end: number): void => {
    if (open === null) {
      return;
    }
    const minutes = Math.floor((end - open.start) / 60_000);
    if (minutes >= minMinutes) {
      segments.push({
        app: open.app,
        windowTitle: open.windowTitle,
        start: new Date(open.start).toISOString(),
        end: new Date(end).toISOString(),
        minutes,
        key: `${open.start}`,
      });
    }
    open = null;
  };

  for (const sample of ordered) {
    const at = Date.parse(sample.at);
    if (Number.isNaN(at)) {
      continue;
    }

    if (sample.idle === true || sample.withheld === true) {
      /*
       * The machine was left alone (or the deny list refused the look) at this
       * moment: the stretch ended here, and saying so is what keeps the day from
       * crediting the time nobody was there for.
       */
      close(at);
      continue;
    }

    /*
     * A different application ends the stretch **at this sample**: the record
     * says the other one was in front a moment ago and this one is now, so the
     * two stretches meet instead of leaving five invented minutes between them.
     */
    if (open !== null && sample.app !== open.app) {
      close(at);
    } else if (open !== null && at - open.at > maxGap) {
      /*
       * A gap is the opposite: nothing was written in between, so the stretch
       * ended somewhere after its own last sample — and the honest end is that
       * last sample rather than the moment the record came back.
       */
      close(open.at);
    }

    if (open === null) {
      open = {
        app: sample.app,
        windowTitle: sample.windowTitle ?? null,
        start: at,
        at,
      };
      continue;
    }
    open.at = at;
  }

  /*
   * The stretch that is still going ends now — but only if the record is still
   * going. A last sample further back than a gap is where the record stopped, and
   * the time since belongs to nobody.
   */
  if (open !== null) {
    const lastAt = open.at;
    close(options.now.getTime() - lastAt > maxGap ? lastAt : options.now.getTime());
  }

  return segments.sort((left, right) => right.minutes - left.minutes);
};
