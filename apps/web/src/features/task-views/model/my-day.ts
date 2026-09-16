/**
 * My Day (`F-TPM-001`, modelled on Microsoft To Do).
 *
 * To Do's signature idea is that "what I am doing today" is not a property of a
 * task: it is a *decision the user makes today*, it can be taken back, and it
 * does not survive the night. Writing that into the notes would be wrong on all
 * three counts, so it lives beside the workspace as a per-day selection
 * (`.orgdown/`, the same place conversation history goes — `ADR-0009`), and a
 * saved list from another day is discarded rather than carried over.
 *
 * Nothing here reads a clock: the day is passed in, so the reset is testable.
 */

/** Workspace-relative path of the saved selection. */
export const MY_DAY_FILE = '.orgdown/my-day.json';

/** Which tasks are on today's list. */
export interface MyDay {
  /** Local day the selection belongs to, `YYYY-MM-DD`. */
  readonly day: string;
  /** Task keys, in the order the user added them. */
  readonly keys: readonly string[];
}

/** Identifies one task across the workspace. */
export interface TaskIdentity {
  /** Whether it lives in the journal or in a note. */
  readonly kind: string;
  /** Entry identifier, or note slug. */
  readonly id: string;
  /** Line the task is written on. */
  readonly lineIndex: number;
}

/**
 * Builds the key a selection stores.
 *
 * The same identity the toggle uses, so a task moved to another line stops
 * being on the list rather than silently pointing at its neighbour.
 *
 * @param task - Task identity.
 * @returns The key.
 */
export const taskKey = (task: TaskIdentity): string => `${task.kind}:${task.id}:${task.lineIndex}`;

/** An empty list for a day. */
export const emptyMyDay = (day: string): MyDay => ({ day, keys: [] });

/**
 * Reads a saved selection, discarding one from another day.
 *
 * A malformed or missing file is an empty list: this is a convenience, and
 * failing to read it must never keep the user out of their tasks.
 *
 * @param text - File contents, or `null` when there is none.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns The selection for today.
 */
export const parseMyDay = (text: string | null, today: string): MyDay => {
  if (text === null) {
    return emptyMyDay(today);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return emptyMyDay(today);
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return emptyMyDay(today);
  }

  const record = parsed as { readonly day?: unknown; readonly keys?: unknown };
  if (record.day !== today || !Array.isArray(record.keys)) {
    return emptyMyDay(today);
  }

  return {
    day: today,
    keys: record.keys.filter((key): key is string => typeof key === 'string'),
  };
};

/**
 * Renders a selection for storage.
 * @param myDay - Selection to save.
 * @returns File contents terminated by a single newline.
 */
export const serializeMyDay = (myDay: MyDay): string =>
  `${JSON.stringify({ version: 1, day: myDay.day, keys: myDay.keys }, null, 2)}\n`;

/**
 * Adds a task to the day's list, keeping the order it was added in.
 * @param myDay - Current selection.
 * @param key - Task to add.
 * @returns The new selection, unchanged when it was already there.
 */
export const addToMyDay = (myDay: MyDay, key: string): MyDay =>
  myDay.keys.includes(key) ? myDay : { day: myDay.day, keys: [...myDay.keys, key] };

/**
 * Takes a task off the day's list.
 * @param myDay - Current selection.
 * @param key - Task to remove.
 * @returns The new selection.
 */
export const removeFromMyDay = (myDay: MyDay, key: string): MyDay => ({
  day: myDay.day,
  keys: myDay.keys.filter((candidate) => candidate !== key),
});

/**
 * Drops keys whose task is no longer in the workspace.
 *
 * A finished or deleted task should not keep a place on tomorrow's list — and
 * cleaning up on read is what keeps the file from growing forever.
 *
 * @param myDay - Current selection.
 * @param available - Keys that still exist.
 * @returns The selection, without the keys that are gone.
 */
export const pruneMyDay = (myDay: MyDay, available: ReadonlySet<string>): MyDay => ({
  day: myDay.day,
  keys: myDay.keys.filter((key) => available.has(key)),
});
