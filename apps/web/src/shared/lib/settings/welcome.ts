/**
 * Whether this device has been shown the welcome screen (`ADR-0280`).
 *
 * The flag belongs to the device rather than to the workspace, and that is the
 * whole reason it lives here: the welcome screen introduces the window — what a
 * workspace is, where its files are, what the application may read — **before**
 * a workspace has been chosen. A workspace setting would only exist after the
 * decision the screen is asking for, and the browser carrier without a
 * directory has nowhere to keep one anyway.
 *
 * Failure is read as "already welcomed": a private-mode browser that cannot
 * remember the answer would otherwise open on the welcome screen every time,
 * which is worse than never showing it.
 */

/** Key of the device-side flag. */
export const WELCOME_SEEN_KEY = 'orgdown.welcomed';

/**
 * Whether the welcome screen has been dismissed on this device.
 *
 * @returns `true` when it has been seen, or when the answer cannot be kept.
 */
export const hasSeenWelcome = (): boolean => {
  try {
    /*
     * No store at all is the same answer as a store that refuses: the welcome
     * cannot be remembered here, so it must not be repeated on every load.
     */
    const store = globalThis.localStorage;
    return store === undefined ? true : store.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return true;
  }
};

/**
 * Remembers that the welcome screen has been dismissed.
 *
 * Nothing depends on the write succeeding: the reader has already gone on to
 * their workspace, and the only cost of forgetting is one more welcome.
 */
export const markWelcomeSeen = (): void => {
  try {
    globalThis.localStorage?.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // Nothing to do about it.
  }
};
