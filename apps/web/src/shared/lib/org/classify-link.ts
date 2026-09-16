import { noteNameOfTarget } from '@orgdown/orgdown-core';

/**
 * Decides what an Org link's target means to the application.
 *
 * An allow-list rather than a block-list, for the same reason the export
 * renderer uses one: a scheme nobody thought of — `javascript:`, `data:`, a
 * handler some future browser invents — must not become a live link by default.
 * Anything unrecognised stays text.
 */

/** What activating a link should do. */
export type LinkAction =
  /** Something inside the workspace, addressed by an `orgdown://` reference. */
  | { readonly kind: 'internal'; readonly reference: string }
  /**
   * A file inside the workspace, addressed by a `file:` link.
   *
   * Attachments are written this way because it is what Emacs writes and what
   * any other reader of the file understands; the application renders the ones
   * it knows how to show (`F-CI-002`).
   */
  | { readonly kind: 'file'; readonly path: string }
  /** Somewhere on the web, or a mail client. */
  | { readonly kind: 'external'; readonly href: string }
  /**
   * A bare name — Org's own `[[…]]` with no scheme (`ADR-0151`).
   *
   * Where it points depends on the document it was written in: a `#+NAME:`
   * block of that name wins (`ADR-0018`), and where there is none it is a note
   * called that. That is why this is a *name* and not already a reference: the
   * answer needs the document, and this function only has the target.
   */
  | { readonly kind: 'name'; readonly name: string }
  /** Nothing we will act on. */
  | null;

/**
 * Whether a `file:` target stays inside the workspace.
 *
 * Relative, no traversal, forward slashes only — the same rule the storage port
 * enforces, applied here so a link that could escape the workspace is never
 * treated as an attachment in the first place.
 *
 * @param path - Target of the `file:` link.
 * @returns `true` when the path may be read.
 */
const isWorkspacePath = (path: string): boolean =>
  path !== '' &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  !path.split('/').some((segment) => segment === '' || segment === '.' || segment === '..');

/**
 * Classifies a link target.
 * @param target - Target text from `[[target][label]]`.
 * @returns What to do with it, or `null` when it must stay text.
 */
export const classifyLink = (target: string): LinkAction => {
  const trimmed = target.trim();
  if (trimmed === '') {
    return null;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('orgdown://')) {
    return { kind: 'internal', reference: trimmed };
  }
  if (lower.startsWith('file:')) {
    const path = trimmed.slice('file:'.length);
    return isWorkspacePath(path) ? { kind: 'file', path } : null;
  }
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return { kind: 'external', href: trimmed };
  }
  if (lower.startsWith('mailto:')) {
    return { kind: 'external', href: trimmed };
  }

  /*
   * A bare target is a **name** (`ADR-0151`): in Org it points at a `#+NAME:`
   * block of the document it was written in (`ADR-0018`), and people also write
   * it meaning a note of that name. The caller knows the document, so the
   * caller decides which of the two it is.
   */
  const name = noteNameOfTarget(trimmed);
  if (name !== null) {
    return { kind: 'name', name };
  }

  /*
   * Relative paths are meaningful in an exported document but not inside the
   * application, where they would replace the page. They stay text here; the
   * export renderer still links them.
   */
  return null;
};
