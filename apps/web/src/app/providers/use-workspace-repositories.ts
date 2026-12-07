import { useMemo, useSyncExternalStore } from 'react';
import { applyStep, createUndoStack, type UndoStack } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { createChangeSignal, type ChangeSignal } from '@/shared/lib/workspace/change-signal';
import { useWorkspace } from './workspace-context';
import {
  createJournalRepository,
  type JournalRepository,
} from '@/entities/journal-entry/api/journal-repository';
import { createNoteRepository, type NoteRepository } from '@/entities/note/api/note-repository';
import {
  createAttachmentRepository,
  type AttachmentRepository,
} from '@/entities/attachment/api/attachment-repository';

/*
 * One edit history per carrier.
 *
 * The history is session state about the workspace, not about a file kind: a
 * note edit and a journal edit are both "what I just did", and Cmd+Z should not
 * have to know which one it was. The repository hooks and the pages all reach
 * the same object through here, and a reconnected folder starts a fresh one.
 */
/** Everything two repositories in one workspace have to agree on. */
interface WorkspaceState {
  readonly history: UndoStack;
  readonly signals: ChangeSignal;
}

const states = new WeakMap<StoragePort, WorkspaceState>();

/**
 * Returns the shared state for a carrier, creating it on first use.
 * @param storage - Workspace carrier.
 * @returns Its edit history and change counter.
 */
const stateFor = (storage: StoragePort): WorkspaceState => {
  const existing = states.get(storage);
  if (existing !== undefined) {
    return existing;
  }
  const created: WorkspaceState = {
    history: createUndoStack(),
    signals: createChangeSignal(),
  };
  states.set(storage, created);
  return created;
};

/**
 * Records that the workspace changed without a write from here (`F-DP-005`).
 *
 * The change counter is what every cache compares before reusing what it built,
 * and until now only in-application writes moved it. Plain text is written by
 * other programs too — an editor, a syncing folder — and the app has to notice
 * or it is showing yesterday's file.
 *
 * @param storage - Workspace carrier that changed on disk.
 */
export const markWorkspaceChanged = (storage: StoragePort): void => {
  stateFor(storage).signals.touched();
};

/**
 * Builds the journal repository for the current workspace.
 *
 * Extracted when a third page needed it: the wiring is short but its details —
 * which granularity, which carrier — must not drift between pages.
 *
 * @returns The repository, rebuilt when the workspace or its settings change.
 */
export const useJournalRepository = (): JournalRepository => {
  const { storage, settings } = useWorkspace();
  return useMemo(
    () =>
      createJournalRepository(storage, settings.journalGranularity, {
        ...stateFor(storage),
      }),
    [storage, settings.journalGranularity],
  );
};

/**
 * Builds the note repository for the current workspace.
 * @returns The repository.
 */
export const useNoteRepository = (): NoteRepository => {
  const { storage } = useWorkspace();
  return useMemo(
    () => createNoteRepository(storage, { ...stateFor(storage) }),
    [storage],
  );
};

/**
 * Builds the attachment repository for the current workspace.
 *
 * Separate from the journal and the notes because attachments are not
 * documents: they are bytes that either of the other two point at.
 *
 * @returns The repository.
 */
export const useAttachmentRepository = (): AttachmentRepository => {
  const { storage } = useWorkspace();
  return useMemo(() => createAttachmentRepository(storage), [storage]);
};

/** Undo and redo for the current workspace. */
export interface EditHistory {
  /**
   * Steps back through the workspace's edits.
   * @returns `true` when something was reverted.
   */
  readonly undo: () => Promise<boolean>;
  /**
   * Steps forward again.
   * @returns `true` when something was re-applied.
   */
  readonly redo: () => Promise<boolean>;
}

/**
 * Re-renders when anything in the workspace is written.
 *
 * Views that hold their own copy of derived data — the sidebar's summary, a
 * list of counts — can then stay true without polling: the revision is the
 * subscription, and React does the rest.
 *
 * @returns The current revision; changes whenever a write happened.
 */
export const useWorkspaceRevision = (): number => {
  const { storage } = useWorkspace();
  const { signals } = stateFor(storage);

  return useSyncExternalStore(
    (onStoreChange) => signals.subscribe(onStoreChange),
    () => signals.revision,
  );
};

/**
 * Reaches the workspace's edit history.
 *
 * Used where a page has no repository of its own to ask — and by any page that
 * writes outside the journal, so that undo is one gesture everywhere.
 *
 * @returns The undo and redo actions.
 */
export const useEditHistory = (): EditHistory => {
  const { storage } = useWorkspace();

  return useMemo(() => {
    const { history, signals } = stateFor(storage);
    return {
      undo: async () => {
        const step = history.undo();
        if (step === null) {
          return false;
        }
        // A step is an action: a batch that rewrote several files comes back in
        // one gesture, which is the only kind of undo a user would recognise.
        await applyStep(storage, step, 'before');
        // An undo is a write, whichever repository recorded the step.
        signals.touched();
        return true;
      },
      redo: async () => {
        const step = history.redo();
        if (step === null) {
          return false;
        }
        await applyStep(storage, step, 'after');
        signals.touched();
        return true;
      },
    };
  }, [storage]);
};
