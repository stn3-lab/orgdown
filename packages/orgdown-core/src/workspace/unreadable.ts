/**
 * What a workspace folder holds that the application cannot read (`ADR-0188`).
 *
 * This project manages two directories in somebody's folder: `notes/` and
 * `journal/`. Each has a view over it, and each view reads one shape of file.
 * Everything else in those directories is text a person put there — moved in
 * from another program, written before a setting changed, saved by hand — and a
 * view that silently ignores it is hiding a file that exists (`ADR-0002`).
 *
 * The answer is not to read more shapes: a file that is not a note is not a
 * note, and inventing one for it would be a claim about somebody's text. The
 * answer is to **say which files the view cannot read**, which is the same
 * stance the application already takes about a file it refuses to attach
 * (`ADR-0145`).
 */

/**
 * Whether a path is text somebody wrote, rather than the system's own bookkeeping.
 *
 * A name that begins with a dot (in any directory) is skipped: `.DS_Store`,
 * `.gitkeep` and friends are not a person's writing, and reporting them would
 * teach a reader to ignore the sentence that matters.
 *
 * @param path - Workspace-relative path.
 * @returns `true` when the path should be reported.
 */
export const isReportablePath = (path: string): boolean =>
  path.split('/').every((segment) => segment === '' || !segment.startsWith('.'));
