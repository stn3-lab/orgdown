/**
 * Where the user's "not relevant" verdicts are kept (`ADR-0074`, `ADR-0009`).
 *
 * One file under `.orgdown/ai/`, beside the workspace rather than inside it: the
 * journal holds what the user wrote, and a list of things a machine should stop
 * offering is not writing. Deleting the directory must leave a working
 * workspace — the only thing lost is that the suggestions come back — which is
 * the test every addition to that directory has to pass.
 *
 * One file for all of them, unlike the conversations beside it: a transcript is
 * read one document at a time and belongs to that document, while a verdict is
 * three short fields and every section reads *all* of them to build its list.
 */

import type { StoragePort } from '@/shared/lib/storage';
import {
  parseRejections,
  type SuggestionRejection,
} from './feedback';

/** The file the verdicts live in. */
export const FEEDBACK_PATH = '.orgdown/ai/feedback.json';

/**
 * Reads the stored rejections.
 *
 * @param storage - Workspace carrier.
 * @returns The rejections, oldest first.
 */
export const readRejections = async (
  storage: StoragePort,
): Promise<readonly SuggestionRejection[]> => parseRejections(await storage.readText(FEEDBACK_PATH));

/**
 * Writes the rejections.
 *
 * Written whole rather than appended: the file is small, it is read whole by
 * every section, and a half-written list would be worse than a lost one.
 *
 * @param storage - Workspace carrier.
 * @param rejections - What to keep, oldest first.
 */
export const writeRejections = async (
  storage: StoragePort,
  rejections: readonly SuggestionRejection[],
): Promise<void> => {
  await storage.writeText(FEEDBACK_PATH, `${JSON.stringify({ version: 1, rejected: rejections }, null, 2)}\n`);
};
