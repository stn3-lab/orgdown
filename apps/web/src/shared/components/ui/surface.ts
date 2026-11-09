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

/**
 * The one selected shape in the interface (`ADR-0266`, `ADR-0279`).
 *
 * Navigation, tabs, filters and settings choices all say "this is the current
 * one" the same way: a paper pill, a hairline drawn inside its own edge, and a
 * medium weight. Selection is never a saturated fill. One constant, because
 * seven copies of the same inset shadow drift apart the moment one is edited.
 */
export const ACTIVE_PILL_CLASS =
  'bg-bg-active-pill font-medium text-text-primary shadow-[inset_0_0_0_1px_var(--app-border-active-ring)]';

/** The same selection drawn on a larger object, such as the rail's 光阴 card. */
export const ACTIVE_SURFACE_CLASS =
  'bg-bg-active-pill shadow-[inset_0_0_0_1px_var(--app-border-active-ring)]';

/**
 * A selected option whose background is already the work card's paper.
 *
 * The rail's white selected pill disappears when it is drawn on the settings
 * card, so a bounded choice uses the same neutral selection material as the
 * navigation instead. The inset hairline gives the fill an edge without
 * introducing a focus-ring treatment.
 */
export const ACTIVE_CHOICE_CLASS =
  'border-border-default bg-bg-nav-selected font-medium text-text-primary shadow-[inset_0_0_0_1px_var(--app-border-subtle)]';

/** An unselected bounded choice, with a hover state that is visible on paper. */
export const QUIET_CHOICE_OPTION_CLASS =
  'border-border-subtle text-text-secondary hover:border-border-default hover:bg-bg-ui-hover hover:text-text-primary';

/** The unselected half of the same choice, so both are written once. */
export const QUIET_CHOICE_CLASS =
  'text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary';

/** A control's own shape: 8px corners and the height of a row. */
export const CONTROL_CLASS = 'rounded-control';
