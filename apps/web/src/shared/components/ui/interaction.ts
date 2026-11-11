/*
 * Interaction recipes (`docs/design-system.md` §7).
 *
 * Complete literals rather than fragments: Tailwind reads this file, and a
 * class assembled at a call site never reaches its scanner. Components select
 * one complete role instead of composing a resting recipe with a selected
 * override.
 */

/** The disabled face shared by chrome controls, navigation rows and tabs. */
export const DISABLED_CONTROL_CLASS =
  'disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-secondary';

/** Disabled chrome and navigation controls keep the selected fill they own. */
const DISABLED_SELECTED_CONTROL_CLASS =
  'disabled:cursor-default disabled:opacity-35 disabled:hover:bg-bg-active-pill disabled:hover:text-text-primary';

/** A disabled quiet parent still keeps its softer selected fill. */
const DISABLED_SOFT_SELECTED_CONTROL_CLASS =
  'disabled:cursor-default disabled:opacity-35 disabled:hover:bg-bg-ui disabled:hover:text-text-primary';

/**
 * Navigation rows use the selected fill as their hover state.
 *
 * The pill is the destination's state language; a separate, weaker hover colour
 * makes the same row look like two different objects as the pointer enters it.
 */
const NAVIGATION_HOVER_CLASS = 'hover:bg-bg-active-pill hover:text-text-primary';

/** A neutral selected fill where the object already owns its border. */
export const ACTIVE_FILL_CLASS =
  'bg-bg-nav-selected text-text-primary transition-colors duration-fast ease-standard';

/** A square 24px control in the window chrome, at rest. */
export const CHROME_ICON_BUTTON_CLASS =
  `grid size-6 place-items-center rounded-control text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** A square 24px chrome toggle that is currently on. */
export const CHROME_ICON_BUTTON_SELECTED_CLASS =
  `grid size-6 place-items-center rounded-control bg-bg-active-pill font-medium text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** A square 28px chrome tool, used where the icon needs more air. */
export const CHROME_TOOL_BUTTON_CLASS =
  `grid size-7 place-items-center rounded-control text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** The selected face of a 28px chrome tool. */
export const CHROME_TOOL_BUTTON_SELECTED_CLASS =
  `grid size-7 place-items-center rounded-control bg-bg-active-pill font-medium text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** A chrome control that carries a label. */
export const CHROME_TEXT_BUTTON_CLASS =
  `flex h-7 items-center gap-1.5 rounded-control px-2 text-caption text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** A 32px destination row in the rail or its active-function map, at rest. */
export const NAV_ROW_REST_CLASS =
  `flex h-8 items-center gap-[9px] rounded-control px-[9px] text-caption text-text-secondary transition-colors duration-fast ease-standard ${NAVIGATION_HOVER_CLASS} ${DISABLED_CONTROL_CLASS}`;

/** The 32px destination that currently owns the rail's selected pill. */
export const NAV_ROW_SELECTED_CLASS =
  `flex h-8 items-center gap-[9px] rounded-control bg-bg-active-pill px-[9px] text-caption font-medium text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** A parent destination whose child is current, kept quieter than the child. */
export const NAV_ROW_SOFT_SELECTED_CLASS =
  `flex h-8 items-center gap-[9px] rounded-control bg-bg-ui px-[9px] text-caption font-medium text-text-primary transition-colors duration-fast ease-standard ${DISABLED_SOFT_SELECTED_CONTROL_CLASS}`;

/** One outline row at rest. Depth only moves its text padding, never its shape. */
export const OUTLINE_ROW_REST_CLASS =
  `relative flex w-full items-center rounded-control py-1 pr-2 text-left text-caption leading-4 text-text-secondary transition-colors duration-fast ease-standard ${NAVIGATION_HOVER_CLASS} ${DISABLED_CONTROL_CLASS}`;

/** The outline row for the location the reader is currently in. */
export const OUTLINE_ROW_SELECTED_CLASS =
  `relative flex w-full items-center rounded-control bg-bg-active-pill py-1 pr-2 text-left text-caption font-medium leading-4 text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** An open-document tab at rest. */
export const TAB_ROW_REST_CLASS =
  `flex h-8 min-w-0 items-center rounded-control text-caption text-text-secondary transition-colors duration-fast ease-standard ${NAVIGATION_HOVER_CLASS} ${DISABLED_CONTROL_CLASS}`;

/**
 * The open-document tab currently shown by the address.
 *
 * The selected pill and stronger ink carry the state. Keeping the tab at one
 * weight prevents a title from changing width as the reader moves to it.
 */
export const TAB_ROW_SELECTED_CLASS =
  `flex h-8 min-w-0 items-center rounded-control bg-bg-active-pill text-caption text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** A labelled page action at rest. It belongs to the page, not the window chrome. */
export const PAGE_ACTION_REST_CLASS =
  `flex h-7 shrink-0 items-center gap-1.5 rounded-control px-2 text-label text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** A page action that currently represents an active mode. */
export const PAGE_ACTION_SELECTED_CLASS =
  `flex h-7 shrink-0 items-center gap-1.5 rounded-control bg-bg-active-pill px-2 text-label font-medium text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** A square page action at rest. */
export const PAGE_ICON_ACTION_REST_CLASS =
  `grid size-7 shrink-0 place-items-center rounded-control text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** A square page action that currently represents an active mode. */
export const PAGE_ICON_ACTION_SELECTED_CLASS =
  `grid size-7 shrink-0 place-items-center rounded-control bg-bg-active-pill text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** One destination in the narrow window's bottom navigation. */
export const COMPACT_NAV_ITEM_REST_CLASS =
  `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-control px-1 py-1.5 text-label text-text-secondary transition-colors duration-fast ease-standard ${NAVIGATION_HOVER_CLASS} ${DISABLED_CONTROL_CLASS}`;

/** The current destination in the narrow window's bottom navigation. */
export const COMPACT_NAV_ITEM_SELECTED_CLASS =
  `flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-control px-1 py-1.5 text-label font-medium text-text-primary ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** An unselected unbounded row or chip. */
export const QUIET_CHOICE_REST_CLASS =
  `text-text-secondary transition-colors duration-fast ease-standard hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS}`;

/** A selected unbounded row or chip. */
export const QUIET_CHOICE_SELECTED_CLASS =
  `bg-bg-active-pill font-medium text-text-primary shadow-selected transition-colors duration-fast ease-standard ${DISABLED_SELECTED_CONTROL_CLASS}`;

/** An unselected bounded choice resting on paper. */
export const QUIET_CHOICE_OPTION_REST_CLASS =
  `border border-border-subtle text-text-secondary transition-colors duration-fast ease-standard hover:border-border-default hover:bg-bg-ui-hover hover:text-text-primary ${DISABLED_CONTROL_CLASS} disabled:hover:border-border-subtle`;

/** A selected bounded choice resting on paper. */
export const QUIET_CHOICE_OPTION_SELECTED_CLASS =
  'border border-border-default bg-bg-nav-selected font-medium text-text-primary shadow-choice-selected transition-colors duration-fast ease-standard disabled:cursor-default disabled:opacity-35 disabled:hover:border-border-default disabled:hover:bg-bg-nav-selected disabled:hover:text-text-primary';

/**
 * A card somebody can pick up: a note preview or a ledger row.
 *
 * The pointer may change its material and elevation, but never its position:
 * cards stay still while hover moves colour and shadow only. `shadow-content`
 * belongs to the work card and must never appear here.
 */
export const PICKABLE_CARD_CLASS =
  'rounded-card border border-border-content/65 bg-bg-content/90 shadow-card backdrop-blur-sm transition-[background-color,border-color,box-shadow] duration-standard ease-standard hover:border-border-default hover:bg-bg-content hover:shadow-card-hover';

/** The compact pickable card in the rail. It shares the card elevation contract. */
export const RAIL_CARD_CLASS =
  'bg-rail-card shadow-card transition-[background-color,box-shadow] duration-standard ease-standard hover:bg-rail-card-hover hover:shadow-card-hover';

/** The rail's width and the stage's layout movement. */
export const LAYOUT_MOTION_CLASS =
  'transition-[width,opacity,margin] duration-layout ease-standard motion-reduce:transition-none';

/** The complete state of a navigation row. */
export type NavRowState = 'rest' | 'selected' | 'soft-selected';

/**
 * Selects one navigation-row variant rather than layering a second ink colour
 * over a resting row.
 *
 * @param state - Whether the row is resting, selected, or the quiet parent of
 * the selected child.
 * @returns The complete interaction classes for that state.
 */
export const navRowClass = (state: NavRowState): string => {
  if (state === 'selected') {
    return NAV_ROW_SELECTED_CLASS;
  }
  if (state === 'soft-selected') {
    return NAV_ROW_SOFT_SELECTED_CLASS;
  }
  return NAV_ROW_REST_CLASS;
};

/**
 * Selects one document-tab variant.
 *
 * @param state - Whether this document is the one the address shows.
 * @returns The complete interaction classes for that state.
 */
export const documentTabClass = (state: 'rest' | 'selected'): string =>
  state === 'selected' ? TAB_ROW_SELECTED_CLASS : TAB_ROW_REST_CLASS;

/** The two possible shapes of a page action. */
export type PageActionShape = 'label' | 'icon';

/**
 * Selects one complete page-action recipe.
 *
 * @param shape - Whether the action carries text or only a glyph.
 * @param selected - Whether the action represents an active mode.
 * @returns The complete interaction classes for that action.
 */
export const pageActionClass = (
  shape: PageActionShape,
  selected = false,
): string => {
  if (shape === 'icon') {
    return selected ? PAGE_ICON_ACTION_SELECTED_CLASS : PAGE_ICON_ACTION_REST_CLASS;
  }
  return selected ? PAGE_ACTION_SELECTED_CLASS : PAGE_ACTION_REST_CLASS;
};

/**
 * Selects one bottom-navigation destination variant.
 *
 * @param state - Whether the destination owns the current address.
 * @returns The complete interaction classes for that state.
 */
export const compactNavItemClass = (state: 'rest' | 'selected'): string =>
  state === 'selected' ? COMPACT_NAV_ITEM_SELECTED_CLASS : COMPACT_NAV_ITEM_REST_CLASS;

/**
 * Selects one rail outline-row variant.
 *
 * @param state - Whether the outline names the location the reader is in.
 * @returns The complete interaction classes for that state.
 */
export const outlineRowClass = (state: 'rest' | 'selected'): string =>
  state === 'selected' ? OUTLINE_ROW_SELECTED_CLASS : OUTLINE_ROW_REST_CLASS;

/**
 * Selects one choice variant without composing conflicting text colours.
 *
 * @param selected - Whether the choice is currently chosen.
 * @param bounded - Whether the choice owns a visible border.
 * @returns The complete interaction classes for that state.
 */
export const quietChoiceClass = (selected: boolean, bounded = false): string => {
  if (bounded) {
    return selected
      ? QUIET_CHOICE_OPTION_SELECTED_CLASS
      : QUIET_CHOICE_OPTION_REST_CLASS;
  }
  return selected ? QUIET_CHOICE_SELECTED_CLASS : QUIET_CHOICE_REST_CLASS;
};

/** The three shapes a window-chrome button can take. */
export type ChromeButtonVariant = 'icon' | 'tool' | 'text';

/**
 * Selects one complete window-chrome button recipe.
 *
 * @param variant - The button's size and whether it carries a label.
 * @param selected - Whether the button represents an active mode.
 * @returns The complete interaction classes for that button.
 */
export const chromeButtonClass = (
  variant: ChromeButtonVariant,
  selected = false,
): string => {
  if (variant === 'text') {
    return CHROME_TEXT_BUTTON_CLASS;
  }
  if (variant === 'tool') {
    return selected ? CHROME_TOOL_BUTTON_SELECTED_CLASS : CHROME_TOOL_BUTTON_CLASS;
  }
  return selected ? CHROME_ICON_BUTTON_SELECTED_CLASS : CHROME_ICON_BUTTON_CLASS;
};
