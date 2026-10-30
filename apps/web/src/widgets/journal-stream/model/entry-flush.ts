/**
 * The entries that currently hold text the file has not seen yet.
 *
 * A page action that re-reads the journal — capturing from the composer,
 * reloading after a move — must not do it while an entry is mid-save, or the
 * snapshot it reads is one keystroke behind what is on screen. Each mounted
 * entry registers one writer here, and the page asks them all to finish before
 * it reads (`ADR-0291`).
 *
 * Registration is a set rather than a store: nothing here decides what an entry
 * saves, only when the page may look at the files again.
 */

const writers = new Set<() => Promise<void>>();

/**
 * Adds an entry's writer.
 *
 * @param flush - Writes whatever that entry has pending, and resolves when the
 *   write has landed or failed.
 * @returns A function that removes the registration.
 */
export const registerEntryFlush = (flush: () => Promise<void>): (() => void) => {
  writers.add(flush);
  return () => {
    writers.delete(flush);
  };
};

/**
 * Waits for every mounted entry to finish writing.
 *
 * A failed write is not allowed to strand the page: the entry says so itself,
 * and the caller still gets to read the files. That is why failures are
 * collected rather than rethrown.
 *
 * @returns A promise that settles once every writer has settled.
 */
export const flushJournalEntries = async (): Promise<void> => {
  await Promise.all([...writers].map((flush) => flush().catch(() => undefined)));
};
