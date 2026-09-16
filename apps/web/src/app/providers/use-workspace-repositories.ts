import { useMemo, useSyncExternalStore } from 'react';
import { useMemoizedFn } from 'ahooks';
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
import { runCaptureLoop } from '@/features/plugins/model/capture-loop';
import type { PluginOutcomeTarget } from '@/features/plugins/model/plugin-outcomes';
import {
  readProducedFiles,
  rememberProducedFiles,
} from '@/features/plugins/model/produced-files';
import { withCaptureTriggers } from '@/features/plugins/model/with-capture-triggers';
import { appPluginStore } from '@/features/plugins/store/plugin-store';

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
  /* A capture-triggered plugin may ask for a file as well as an entry. */
  const outcomes = usePluginOutcomeTarget();
  const base = useMemo(
    () =>
      createJournalRepository(storage, settings.journalGranularity, {
        ...stateFor(storage),
      }),
    [storage, settings.journalGranularity],
  );

  /*
   * Every surface that writes an entry goes through this repository, which is
   * why "a capture landed" is one seam rather than a call in each of them
   * (`ADR-0134`). The loop writes what a plugin asks for through **this** base
   * repository — undecorated — so an entry a plugin asked for is written like
   * any other and does not wake the plugins again.
   */
  return useMemo(
    () =>
      withCaptureTriggers(base, (capture) => {
        void runCaptureLoop(capture, {
          store: appPluginStore,
          outcomes: {
            ...outcomes,
            write: async (text, proposedBy) => {
              await base.capture(text, { proposedBy });
            },
          },
        });
      }),
    [base, outcomes],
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
 * Writes an entry the application was asked for by a plugin (`ADR-0134`).
 *
 * Deliberately **undecorated**: an entry a plugin asked for is written like any
 * other — same history, same one `Cmd+Z` — but it is not an event, so it does not
 * wake the capture triggers again. One rule for both ways a plugin can ask for
 * an entry, and the rule is what makes a plugin that always proposes a capture
 * terminate instead of looping.
 *
 * @returns A writer that takes the entry's text.
 */
export const usePluginWriter = (): ((text: string, proposedBy: string) => Promise<void>) => {
  const { storage, settings } = useWorkspace();
  const base = useMemo(
    () =>
      createJournalRepository(storage, settings.journalGranularity, {
        ...stateFor(storage),
      }),
    [storage, settings.journalGranularity],
  );

  return useMemoizedFn(async (text: string, proposedBy: string) => {
    await base.capture(text, { proposedBy });
  });
};

/**
 * Creates a file the application was asked for by a plugin (`ADR-0140`).
 *
 * **Only a new file**: a path that is already there is refused, because creating
 * something is an addition and `ADR-0026` lets the application make those
 * directly, while overwriting what somebody wrote is an edit that needs a person
 * to say yes. The file is recorded in the workspace's undo stack with nothing
 * before it, so one `Cmd+Z` takes it away again — the same promise a note this
 * application creates makes.
 *
 * What a plugin produces is *its* choice of path, inside the workspace: the
 * guide recommends `journal/attachments/`, where every other file that is not
 * text already lives, so the artifact can be linked like anything else
 * (`ADR-0080`).
 *
 * @returns A creator that takes a workspace-relative path and its text.
 */
export const useArtifactWriter = (): ((path: string, text: string) => Promise<void>) => {
  const { storage } = useWorkspace();

  return useMemoizedFn(async (path: string, text: string) => {
    const existing = await storage.readText(path);
    if (existing !== null) {
      throw new Error(`${path} 已经在了。`);
    }
    const state = stateFor(storage);
    await storage.writeText(path, text);
    // A file that was not there has nothing before it, which is how undoing a
    // creation removes it rather than emptying it.
    state.history.record({ path, before: null, after: text });
    state.signals.touched();
  });
};

/**
 * Replaces a file the application already wrote for a plugin (`ADR-0150`).
 *
 * The other half of the artifact writer: creating a file is an addition, and
 * **refreshing the file a plugin produced** is an edit — of the plugin's own
 * output, which is why it may happen without a person saying yes to each line.
 * It goes through the same storage port and the same undo stack (with the text
 * that was there as its `before`), so one `Cmd+Z` puts the previous version
 * back — the promise every other write in this application makes.
 *
 * A path that is not there is refused: the plugin produced it, somebody deleted
 * it, and recreating it is the `creates` half of the protocol (`ADR-0140`), not
 * this one.
 *
 * @returns An updater that takes a workspace-relative path and its new text.
 */
export const useArtifactUpdater = (): ((path: string, text: string) => Promise<void>) => {
  const { storage } = useWorkspace();

  return useMemoizedFn(async (path: string, text: string) => {
    const before = await storage.readText(path);
    if (before === null) {
      throw new Error(`${path} 不在了。`);
    }
    // Nothing to write and nothing to undo: a run that produced the same bytes
    // is not an edit.
    if (before === text) {
      return;
    }
    const state = stateFor(storage);
    await storage.writeText(path, text);
    state.history.record({ path, before, after: text });
    state.signals.touched();
  });
};

/**
 * Everything that applying a plugin's proposals needs (`ADR-0150`).
 *
 * One object rather than five functions threaded through three call sites: the
 * writers and the produced-files memory always travel together, and a surface
 * that had to assemble them itself would be a surface that could forget one.
 *
 * @returns The target to hand a run or an event.
 */
export const usePluginOutcomeTarget = (): PluginOutcomeTarget => {
  const { storage } = useWorkspace();
  const write = usePluginWriter();
  const create = useArtifactWriter();
  const update = useArtifactUpdater();
  /*
   * The produced-files memory is read and written **at call time**, like the
   * writers above and for the same reason: a call can span the moment the
   * workspace resolves (memory carrier → the folder the user opened), and a
   * plain closure here is how one half of a write lands in the folder while the
   * other half lands in a carrier that is thrown away — a file that was created
   * and never remembered as produced, which is a connector that can never
   * refresh it (`ADR-0150`). Found by the `A7` connector probe.
   */
  const readProduced = useMemoizedFn((id: string) => readProducedFiles(storage, id));
  const rememberProduced = useMemoizedFn((id: string, paths: readonly string[]) =>
    rememberProducedFiles(storage, id, paths),
  );

  return useMemo(
    () => ({
      write,
      create,
      update,
      readProduced,
      rememberProduced,
    }),
    [write, create, update, readProduced, rememberProduced],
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
