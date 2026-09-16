/**
 * Undo history for text edits (`F-OE-016`).
 *
 * The stack stores the *before* and *after* text of a whole file rather than a
 * diff, which is what makes undo exact: reverting is writing `before` back, so
 * there is no reconstruction to get wrong. It is only affordable because this
 * application edits plain text (ADR-0002) and because one user action produces
 * one write.
 *
 * The stack is bookkeeping only. It never touches storage, and it is not a
 * source of truth: losing it loses nothing but the ability to step backwards.
 */

/**
 * One reversible action.
 *
 * An action is usually one write — typing in an entry, saving a note — but a
 * batch is one action too: renaming a tag rewrites every file that mentions it,
 * and stepping back through those one file at a time would be the wrong model.
 * The stack therefore stores *steps*, and a step holds the writes it made.
 */
export interface UndoStep {
  /** The writes this action made, in the order it made them. */
  readonly edits: readonly UndoableEdit[];
}

/** One reversible write to a workspace file. */
export interface UndoableEdit {
  /** Workspace-relative path that was written. */
  readonly path: string;
  /**
   * Contents before the write, or `null` when the file did not exist.
   *
   * Existence is part of the state being restored: undoing the first capture of
   * a week has to remove the file it created, not leave an empty one behind.
   */
  readonly before: string | null;
  /** Contents after the write, or `null` when the write removed the file. */
  readonly after: string | null;
}

/**
 * What an undo needs from a carrier.
 *
 * Structurally satisfied by the storage port, and deliberately narrower:
 * restoring a file is not the place to discover that a carrier can also list
 * directories.
 */
export interface EditCarrier {
  writeText(path: string, text: string): Promise<void>;
  remove(path: string): Promise<void>;
}

/**
 * Applies one side of an edit to a carrier.
 *
 * The single place that knows `null` means "no file", so no two undo paths in
 * the application can disagree about what a missing file means.
 *
 * @param carrier - Where to write.
 * @param edit - The edit to apply.
 * @param side - Which contents to restore.
 */
export const applyEdit = async (
  carrier: EditCarrier,
  edit: UndoableEdit,
  side: 'before' | 'after',
): Promise<void> => {
  const text = side === 'before' ? edit.before : edit.after;

  if (text === null) {
    await carrier.remove(edit.path);
    return;
  }

  await carrier.writeText(edit.path, text);
};

/**
 * Applies one side of a whole action.
 *
 * The order is kept: a step is a sequence of writes, and two edits to the same
 * file would only be correct in the order they were made.
 *
 * @param carrier - Where to write.
 * @param step - The action to apply.
 * @param side - Which contents to restore.
 */
export const applyStep = async (
  carrier: EditCarrier,
  step: UndoStep,
  side: 'before' | 'after',
): Promise<void> => {
  for (const edit of step.edits) {
    await applyEdit(carrier, edit, side);
  }
};

/** Configuration for {@link createUndoStack}. */
export interface UndoStackOptions {
  /**
   * Maximum number of steps kept. Older steps are dropped, which bounds memory
   * on a workspace with very large files.
   */
  readonly limit?: number;
}

/** A bounded, two-sided history. */
export interface UndoStack {
  /**
   * Adds one write as its own step, discarding any redo branch.
   *
   * Recording is what makes "undo then do something else" correct: the old
   * forward history is no longer reachable.
   *
   * @param edit - The write that happened.
   */
  record(edit: UndoableEdit): void;
  /**
   * Adds several writes as one step.
   *
   * A batch that could only be undone one file at a time is not undoable in any
   * sense a user would recognise; an empty batch is not a step at all.
   *
   * @param edits - The writes that happened, in order.
   */
  recordAll(edits: readonly UndoableEdit[]): void;
  /**
   * Steps back.
   * @returns The action to revert, or `null` when there is nothing to undo.
   */
  undo(): UndoStep | null;
  /**
   * Steps forward again after an undo.
   * @returns The action to re-apply, or `null` when there is nothing to redo.
   */
  redo(): UndoStep | null;
  /** Whether {@link UndoStack.undo} would return a step. */
  readonly canUndo: boolean;
  /** Whether {@link UndoStack.redo} would return a step. */
  readonly canRedo: boolean;
  /** Steps currently available to undo. */
  readonly depth: number;
}

/** Default history depth. */
export const DEFAULT_UNDO_LIMIT = 100;

/**
 * Creates an empty history.
 * @param options - Stack configuration.
 * @returns The stack.
 */
export const createUndoStack = (options: UndoStackOptions = {}): UndoStack => {
  const limit = Math.max(1, options.limit ?? DEFAULT_UNDO_LIMIT);
  const past: UndoStep[] = [];
  const future: UndoStep[] = [];

  const recordAll = (edits: readonly UndoableEdit[]): void => {
    if (edits.length === 0) {
      return;
    }
    past.push({ edits: [...edits] });
    if (past.length > limit) {
      past.shift();
    }
    // A new action invalidates the redo branch.
    future.length = 0;
  };

  return {
    record: (edit) => recordAll([edit]),
    recordAll,

    undo: () => {
      const step = past.pop();
      if (step === undefined) {
        return null;
      }
      future.push(step);
      return step;
    },

    redo: () => {
      const step = future.pop();
      if (step === undefined) {
        return null;
      }
      past.push(step);
      return step;
    },

    get canUndo() {
      return past.length > 0;
    },

    get canRedo() {
      return future.length > 0;
    },

    get depth() {
      return past.length;
    },
  };
};
