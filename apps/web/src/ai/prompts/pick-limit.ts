/**
 * How many items a picking prompt may ask one answer to name (`F-IA-005` AC32).
 *
 * Four prompts in this feature end with the same sentence — "at most N, most
 * important first" — and N is now something the reader sets in 设置 ▸ 洞察. What
 * has to agree is the sentence the agent reads and the number of rows the
 * application keeps from the answer, so both come from here: a request that says
 * five and an interface that shows two is the kind of difference nobody notices
 * until they compare the bill.
 */

/**
 * The most any answer may name, whatever a settings file says.
 *
 * Twelve, the ceiling the insight budget itself is clamped to (`ADR-0201`): past
 * a dozen, a list of suggestions stops being a shortlist.
 */
export const PICK_LIMIT_MAX = 12;

/**
 * Keeps a caller's number inside what a request may ask for.
 *
 * A caller with no opinion gets the prompt's own ceiling — the behaviour before
 * this setting existed. Zero never reaches here: a kind set to zero does not ask
 * at all (`ADR-0201`), and a request for "at most none" would be a request to
 * make for no reason.
 *
 * @param limit - What the caller asked for, if anything.
 * @param fallback - The prompt's own ceiling.
 * @returns A whole number between 1 and {@link PICK_LIMIT_MAX}.
 */
export const clampPickLimit = (limit: number | undefined, fallback: number): number =>
  limit === undefined || !Number.isFinite(limit)
    ? fallback
    : Math.min(PICK_LIMIT_MAX, Math.max(1, Math.trunc(limit)));
