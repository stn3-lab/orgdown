/**
 * The two ways a repository writes.
 *
 * Every write goes through here so undo history and the workspace change signal
 * are updated in one place: a write that skipped either would leave a view
 * showing text the file no longer has.
 */

import type { StoragePort } from '@/shared/lib/storage';
import type { UndoStack } from '@orgdown/orgdown-core';
import type { ChangeSignal } from '@/shared/lib/workspace/change-signal';

/** A file and its new contents, in the order the caller made the changes. */
export interface PlannedWrite {
  readonly path: string;
  readonly next: string;
}

/** Writes one or several files as undoable steps. */
export interface WriteJournal {
  writeWithHistory(path: string, next: string): Promise<void>;
  writeAllWithHistory(writes: readonly PlannedWrite[]): Promise<boolean>;
}

/**
 * Creates the write helpers.
 *
 * @param storage - Workspace carrier.
 * @param history - Edit history to record into.
 * @param signals - Change counter shared with every other writer.
 * @returns The writer.
 */
export const createWriteJournal = (
  storage: StoragePort,
  history: UndoStack,
  signals: ChangeSignal,
): WriteJournal => {
  /**
   * Writes a file and records the step needed to undo it.
   * @param path - Workspace-relative file path.
   * @param next - New contents.
   */
  const writeWithHistory = async (path: string, next: string): Promise<void> => {
    // Read verbatim: `null` means the file did not exist, and an undo of the
    // write that created it has to remove the file rather than empty it.
    const before = await storage.readText(path);
    if (before === next) {
      return;
    }
    await storage.writeText(path, next);
    history.record({ path, before, after: next });
    // The text changed, so every derived answer built so far is stale.
    signals.touched();
  };

  /**
   * Writes several files as **one** step (`ADR-0016`).
   *
   * One action in the interface is one thing to undo, and an action that touches
   * two documents is not two actions: re-filing a recorded interval under
   * another task removes a line from one file and writes it into another
   * (`ADR-0182`), and undoing that one file at a time is not undoable in any
   * sense a user would recognise.
   *
   * @param writes - Paths and their new contents, in the order they were made.
   * @returns Whether anything changed.
   */
  const writeAllWithHistory = async (
    writes: readonly PlannedWrite[],
  ): Promise<boolean> => {
    const edits: { readonly path: string; readonly before: string | null; readonly after: string }[] =
      [];
    for (const write of writes) {
      const before = await storage.readText(write.path);
      if (before === write.next) {
        continue;
      }
      edits.push({ path: write.path, before, after: write.next });
    }
    if (edits.length === 0) {
      return false;
    }
    for (const edit of edits) {
      await storage.writeText(edit.path, edit.after);
    }
    history.recordAll(edits);
    signals.touched();
    return true;
  };

  return { writeWithHistory, writeAllWithHistory };
};
