import { createContext, useContext } from 'react';
import type { StoragePort } from '@/shared/lib/storage';
import type { WorkspaceSettings } from '@/shared/lib/settings/workspace-settings';

/** Lifecycle of workspace storage resolution. */
export type WorkspaceStatus = 'resolving' | 'memory' | 'indexeddb' | 'directory';

/** Storage binding exposed to the application. */
export interface Workspace {
  /** Carrier currently backing the workspace. */
  readonly storage: StoragePort;
  /** How the carrier was resolved, for status messaging. */
  readonly status: WorkspaceStatus;
  /** Whether the carrier is a real user-owned directory (ADR-0002). */
  readonly isSovereign: boolean;
  /** Whether this browser can grant a directory at all. */
  readonly canConnectDirectory: boolean;
  /** Configuration stored beside the workspace content. */
  readonly settings: WorkspaceSettings;
  /**
   * Prompts the user for a workspace directory.
   * @returns `true` when a directory was granted.
   */
  readonly connectDirectory: () => Promise<boolean>;
  /**
   * Persists a settings change.
   * @param patch - Settings to merge into the current configuration.
   */
  readonly updateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  /**
   * Name of the development dataset this workspace is a copy of, or `null`.
   *
   * Present only when the app was started with a dataset
   * (`docs/guides/dev-datasets.md`): the banner reads it, and everything that
   * treats this workspace as somebody's real one asks first.
   */
  readonly seed?: string | null;
  /**
   * Puts the development dataset back, discarding this session's edits.
   *
   * Absent when there is no dataset: there is nothing to restore, and a control
   * that silently does nothing is worse than no control.
   */
  readonly resetSeed?: () => Promise<void>;
}

export const WorkspaceContext = createContext<Workspace | null>(null);

/**
 * Accesses the workspace storage binding.
 * @returns The current workspace.
 * @throws {Error} When used outside a `WorkspaceProvider`.
 */
export const useWorkspace = (): Workspace => {
  const workspace = useContext(WorkspaceContext);
  if (workspace === null) {
    throw new Error('useWorkspace must be used inside a WorkspaceProvider.');
  }
  return workspace;
};
