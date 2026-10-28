/*
 * The three materials this interface has (`docs/design-system.md` §2).
 *
 * Complete literals rather than fragments: Tailwind reads this file, and a
 * class assembled at a call site never reaches its scanner.
 */

/**
 * The work card: the one raised surface in the window.
 *
 * The shell draws exactly one, in `Layout`; a page does not paint a second
 * dashboard inside it.
 */
export const WORK_CARD_CLASS =
  'rounded-content-card border border-border-content bg-bg-content shadow-content';

/**
 * A material card: an independent object resting on the page's paper.
 *
 * Used for something that can be picked up — a note in a pile, a preview, a
 * dialog — never for a group of rows that simply belong together.
 */
export const MATERIAL_CARD_CLASS =
  'rounded-[var(--app-card-radius)] border border-border-subtle bg-bg-subtle shadow-card';

/** A quiet panel for metadata or tools inside a page. */
export const QUIET_SURFACE_CLASS = 'rounded-[var(--app-panel-radius)] bg-quiet-surface';

/** A control's own shape: 8px corners and the height of a row. */
export const CONTROL_CLASS = 'rounded-[8px]';
