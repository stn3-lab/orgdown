/**
 * "Something changed the folder while you were looking at it" (`ADR-0004`).
 *
 * The change counter (`change-signal.ts`) is what makes a *view* re-read; it is
 * deliberately a number, and a number cannot say why. This is the other half:
 * when the workspace watch notices a write that did not come from here, the
 * window says so once, and goes quiet.
 *
 * A store rather than a context: the writer is a hook deep in the provider tree
 * and the reader is a notice in the shell, and neither should have to know about
 * the other to agree on one sentence.
 */

/** How long the notice stays up: long enough to read, short enough to ignore. */
export const EXTERNAL_CHANGE_NOTICE_MS = 8_000;

/** The state a notice reads. */
export interface ExternalChangeState {
  /** Increases once per announced change; `0` before anything happened. */
  readonly revision: number;
  /** When the last one was announced, for the notice's own clock. */
  readonly at: number | null;
}

const listeners = new Set<() => void>();
let state: ExternalChangeState = { revision: 0, at: null };

/**
 * Says that the folder changed outside the application.
 *
 * Called by the workspace watch beside the counter it moves: the counter makes
 * the views right, this makes the person unsurprised.
 *
 * @param at - When it was noticed, in milliseconds; injected in tests.
 */
export const announceExternalChange = (at: number = Date.now()): void => {
  state = { revision: state.revision + 1, at };
  for (const listener of listeners) {
    listener();
  }
};

/**
 * Watches for announcements.
 *
 * @param listener - Called after each one.
 * @returns A function that stops watching.
 */
export const subscribeToExternalChanges = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * The state as it stands.
 *
 * @returns The revision and when the last change was announced.
 */
export const externalChangeState = (): ExternalChangeState => state;

/**
 * Forgets every announcement, for a test that starts from nothing.
 */
export const resetExternalChanges = (): void => {
  state = { revision: 0, at: null };
  listeners.clear();
};
