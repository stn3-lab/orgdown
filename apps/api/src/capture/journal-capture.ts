/**
 * Capture without a window (`F-CI-004`, `ADR-0012` stage C3).
 *
 * The renderer writes whenever it is open. This is the path for the runs where
 * nothing is open — automation, and the command line — and it appends through
 * the **same core functions** the interface uses, so a bucket written here is
 * indistinguishable from one written there. Two writers, one format, one
 * definition (`ADR-0002`).
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  appendJournalEntry,
  bucketForEntry,
  createJournalEntry,
  readJournalGranularity,
  SETTINGS_FILE,
} from '@orgdown/orgdown-core';

/** Context the shell or the command line can hand over with a capture. */
export interface CaptureContext {
  /** A URL the capture is about, when the shell knows one. */
  readonly sourceUrl?: string | null;
  /** Document the capture was taken from, as an `orgdown://` reference. */
  readonly capturedFrom?: string | null;
  /** Identity of the application that was in front. */
  readonly capturedApp?: string | null;
  /** Title of the window that was in front. */
  readonly capturedWindow?: string | null;
}

/** What to write, and where. */
export interface JournalCaptureOptions {
  /** Workspace directory the journal lives in. */
  readonly workspace: string;
  /** Text to store. */
  readonly text: string;
  /** Context to record beside it. */
  readonly context?: CaptureContext;
  /** Timestamp override; intended for tests. */
  readonly now?: string;
}

/** Where a capture landed. */
export interface CaptureOutcome {
  /** Identifier of the new entry. */
  readonly id: string;
  /** Workspace-relative path of the bucket that holds it. */
  readonly bucket: string;
  /** Capture time, ISO 8601. */
  readonly createdAt: string;
}

/**
 * Reads the workspace configuration, if it is there.
 * @param workspace - Workspace directory.
 * @returns File contents, or `null` when it cannot be read.
 */
const readSettings = async (workspace: string): Promise<string | null> => {
  try {
    return await readFile(join(workspace, SETTINGS_FILE), 'utf8');
  } catch {
    // A workspace without a configuration file is the normal first run.
    return null;
  }
};

/**
 * Appends run one at a time, per workspace.
 *
 * Writing an entry is read-modify-write on one file. Two captures that arrive
 * together would otherwise both read the old text and the second write would
 * drop the first. The bridge is the only writer while no window is open
 * (`ADR-0012` §4), so a queue inside this process is enough to make that
 * promise true.
 */
const queues = new Map<string, Promise<unknown>>();

/**
 * Runs an action after every action already queued for a key.
 * @param key - Queue to join, e.g. the workspace directory.
 * @param action - Work to serialise.
 * @returns The action's result.
 */
const serialise = async <T>(key: string, action: () => Promise<T>): Promise<T> => {
  const pending = queues.get(key) ?? Promise.resolve();
  // `then(action, action)` so a failed capture does not block the next one.
  const next = pending.then(action, action);
  queues.set(
    key,
    next.catch(() => undefined),
  );
  return next;
};

/**
 * Appends a capture to the workspace journal.
 *
 * @param options - Workspace, text, context and clock.
 * @returns Where the entry landed.
 * @throws {Error} When the text is empty once trimmed.
 */
export const captureIntoWorkspace = async (
  options: JournalCaptureOptions,
): Promise<CaptureOutcome> =>
  serialise(options.workspace, async () => {
    const context = options.context ?? {};
    const draft = createJournalEntry(options.text, {
      ...(options.now === undefined ? {} : { now: options.now }),
      /*
       * Context goes in as it arrived. The rules that make a window title a
       * single capped line live in the format itself, so every writer applies
       * the same one — including the shell, later, and the application today.
       */
      sourceUrl: context.sourceUrl ?? null,
      capturedFrom: context.capturedFrom ?? null,
      capturedApp: context.capturedApp ?? null,
      capturedWindow: context.capturedWindow ?? null,
    });

    if (draft === null) {
      throw new Error('Capture text is empty.');
    }

    const granularity = readJournalGranularity(await readSettings(options.workspace));
    const bucket = bucketForEntry(draft, granularity);
    const path = join(options.workspace, bucket.path);
    const existing = await readFile(path, 'utf8').catch(() => '');

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, appendJournalEntry(existing, draft, bucket), 'utf8');

    return { id: draft.id, bucket: bucket.path, createdAt: draft.createdAt };
  });
