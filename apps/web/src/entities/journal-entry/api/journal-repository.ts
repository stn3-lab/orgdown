/**
 * Reads and edits the journal directory.
 *
 * The implementation is split by domain — entries, clocks, tasks, documents and
 * search — under this directory; this module is the composition root and the
 * public surface, so callers keep importing the same `JournalRepository`,
 * `createJournalRepository` and types from one place.
 */

import type { JournalGranularity } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { createClockCommands } from './journal-clocks';
import { createJournalContext } from './journal-context';
import { createDocumentCommands } from './journal-documents';
import { createEntryCommands } from './journal-entries';
import { createSearchQueries } from './journal-search';
import { createTaskCommands } from './journal-tasks';
import type {
  JournalRepository,
  JournalRepositoryOptions,
} from './journal-types';

export type {
  BacklinkSource,
  CaptureContext,
  ClockRef,
  DocumentIndexEntry,
  DocumentMaterial,
  JournalEntryRef,
  JournalRepository,
  JournalRepositoryOptions,
  PreviewDocument,
  RuleMatch,
  WorkspaceActivity,
  WorkspaceClock,
  WorkspaceClockRecord,
  WorkspaceDay,
  WorkspaceStats,
  WorkspaceStampRecord,
  WorkspaceTask,
  WorkspaceTaskList,
} from './journal-types';
export { SEARCH_LIMIT, taskClockKey } from './journal-types';

/**
 * Creates a repository over a storage port.
 * @param storage - Workspace carrier.
 * @param granularity - Journal granularity from the workspace settings.
 * @param options - Injectable clock, history and change signal.
 * @returns The repository.
 */
export const createJournalRepository = (
  storage: StoragePort,
  granularity: JournalGranularity,
  options: JournalRepositoryOptions = {},
): JournalRepository => {
  const context = createJournalContext(storage, granularity, options);

  return {
    ...createEntryCommands(context),
    ...createSearchQueries(context),
    ...createTaskCommands(context),
    ...createClockCommands(context),
    ...createDocumentCommands(context),
  };
};
