/**
 * How far ahead a deadline is counted down (`F-TPM-001`).
 *
 * The number is a workspace setting, and the task list is what reads it, so it
 * lives here rather than in the feature: settings are read before any view
 * exists, and a shared module may not reach into a feature for a constant.
 */

/**
 * The default, which is Org's own `org-deadline-warning-days`.
 *
 * Fourteen days: a promise inside two weeks is close enough to say how close,
 * and one beyond it is a date. The product model cites Org for exactly this
 * (R5), so the number a user gets without choosing is the number Emacs gives
 * them.
 */
export const DEFAULT_DEADLINE_WARNING_DAYS = 14;

/** The furthest a workspace may push the window, so it stays a window. */
export const MAX_DEADLINE_WARNING_DAYS = 60;

/**
 * Clamps a warning window somebody typed into a settings file.
 *
 * `0` is a real answer — "do not count down" — and anything that is not a number
 * falls back to the default rather than to silence: a corrupt settings file must
 * not quietly change what the list says about somebody's promises.
 *
 * @param value - Candidate number of days.
 * @returns A whole number of days within range, or the default.
 */
export const parseDeadlineWarningDays = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_DEADLINE_WARNING_DAYS, Math.max(0, Math.round(value)))
    : DEFAULT_DEADLINE_WARNING_DAYS;
