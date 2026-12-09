/**
 * Everything a domain module needs from the repository it is part of.
 *
 * The snapshot cache, the write history and the workspace clock are one per
 * repository; the modules below receive them rather than closing over their own
 * copies, so the pieces still behave as one repository.
 */

import { createChangeSignal, type ChangeSignal } from '@/shared/lib/workspace/change-signal';
import { createUndoStack, type UndoStack } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import type { JournalGranularity } from '@orgdown/orgdown-core';
import type { JournalRepositoryOptions } from './journal-types';
import {
  createSnapshotReader,
  type SnapshotReader,
} from './journal-snapshot';
import { createWriteJournal, type WriteJournal } from './journal-writes';

/** The shared state of one journal repository. */
export interface JournalContext extends SnapshotReader, WriteJournal {
  readonly storage: StoragePort;
  readonly granularity: JournalGranularity;
  /** Injectable clock, so tests do not depend on wall-clock time. */
  readonly now: () => string;
  readonly history: UndoStack;
  /** Writes made anywhere in the workspace, so a snapshot can tell when it is old. */
  readonly signals: ChangeSignal;
}

/**
 * Builds the shared context once per repository.
 *
 * @param storage - Workspace carrier.
 * @param granularity - Journal granularity from the workspace settings.
 * @param options - Injectable clock, history and change signal.
 * @returns The context every domain module reads from.
 */
export const createJournalContext = (
  storage: StoragePort,
  granularity: JournalGranularity,
  options: JournalRepositoryOptions = {},
): JournalContext => {
  const now = options.now ?? (() => new Date().toISOString());
  /*
   * Ephemeral, in-memory history. It is not persisted and not a source of
   * truth: losing it costs the ability to step backwards, nothing more
   * (ADR-0002). A repository built without one starts empty, which is what a
   * test wants and what a fresh workspace gets.
   */
  const history = options.history ?? createUndoStack();
  /** Writes made anywhere in the workspace, so a snapshot can tell when it is old. */
  const signals = options.signals ?? createChangeSignal();

  return {
    storage,
    granularity,
    now,
    history,
    signals,
    ...createSnapshotReader(storage, granularity, signals),
    ...createWriteJournal(storage, history, signals),
  };
};
