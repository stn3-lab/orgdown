/**
 * A counter that every workspace write bumps.
 *
 * Derived views (search, tags, the link graph, the task list) are built from a
 * snapshot of the workspace, and a snapshot is only trustworthy while nothing
 * has written. Each repository records its writes here; each cache compares the
 * revision before reusing what it built. A missing bump is invisible until a
 * view contradicts a file, which is why the counter is checked rather than
 * assumed.
 *
 * Deliberately not an event bus: a number is enough for a cache to decide
 * "rebuild", it cannot leak listeners, and it costs nothing when nobody reads.
 */
export interface ChangeSignal {
  /** Increases once per write to the workspace. */
  readonly revision: number;
  /** Records that the workspace changed. */
  touched(): void;
  /**
   * Watches for writes.
   *
   * A cache can compare the revision when it runs, but a view that is already
   * on screen has to be told — otherwise the sidebar keeps yesterday's count
   * until the page is reloaded.
   *
   * @param listener - Called after every write.
   * @returns A function that stops watching.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * Creates a signal.
 * @returns A signal starting at revision 0.
 */
export const createChangeSignal = (): ChangeSignal => {
  let revision = 0;
  const listeners = new Set<() => void>();

  return {
    get revision() {
      return revision;
    },
    touched: () => {
      revision += 1;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
