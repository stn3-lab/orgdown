/**
 * When a running clock has been left on for too long (`F-TPM-007`, `ADR-0028`).
 *
 * Emacs retrieves an incomplete clock after a restart and asks what to do with
 * it ("Resolving idle time"). The question only has an interesting answer once
 * the clock has clearly outlived the session that started it, so the rule here
 * is a whole working day: twelve hours. A clock younger than that is simply
 * running — the user may still be working — and interrupting them to ask about
 * something they started an hour ago would be the machine inventing a problem.
 */

/** Minutes a clock may run before the interface asks about it. */
export const STALE_CLOCK_MINUTES = 12 * 60;

/**
 * Whether a clock has run long enough to be worth asking about.
 * @param startedAt - When the clock started.
 * @param now - The moment to measure against.
 * @returns `true` when the clock is older than {@link STALE_CLOCK_MINUTES}.
 */
export const isStaleClock = (startedAt: Date, now: Date): boolean =>
  now.getTime() - startedAt.getTime() >= STALE_CLOCK_MINUTES * 60_000;
