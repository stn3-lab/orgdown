/**
 * Where the references beside a document sit (`ADR-0290`).
 *
 * A reference is a link written on one line, so its card belongs on that line.
 * This is the arithmetic that turns line positions into card positions: it
 * pushes a card down when it would sit on top of the one above it, and it hands
 * back the counts for the references too far away to draw. None of it needs
 * React, which is what makes the rules checkable on their own.
 */

/** A reference, and where its line is — in the rail's own coordinates. */
export interface RailPosition<T> {
  /** The reference itself, unchanged. */
  readonly item: T;
  /** Distance from the rail's top edge to the line that quotes it. */
  readonly top: number;
}

/** A material group and the height it needs, before overlap is resolved. */
export interface GroupRailPosition<T> extends RailPosition<T> {
  /** Height of the whole paragraph card. */
  readonly height: number;
  /** How far this item may be pushed before it is counted as crowded. */
  readonly maxDrift?: number;
}

/** The numbers a rail is drawn with. */
export interface RailLayoutOptions {
  /** Height of the visible window. */
  readonly height: number;
  /** Height of one card. */
  readonly cardHeight: number;
  /** Least distance between two cards. */
  readonly gap: number;
  /** How far past either edge still counts as "near"; one screen is enough. */
  readonly overscan: number;
  /** How far a card may be pushed from its line before it is not on it anymore. */
  readonly maxDrift: number;
}

/** One card to draw, at the position it is drawn. */
export interface RailCard<T> {
  readonly item: T;
  /** Its top, in the rail's coordinates, after overlap was resolved. */
  readonly top: number;
}

/** What a rail draws, and what it can only count. */
export interface RailLayout<T> {
  /** Cards that fit near the window, in line order, with overlap resolved. */
  readonly cards: readonly RailCard<T>[];
  /** References above the window, counted rather than drawn. */
  readonly above: number;
  /** The highest reference above the window, for the row that says so. */
  readonly aboveItem: T | null;
  /** References below the window. */
  readonly below: number;
  /** The lowest reference below the window. */
  readonly belowItem: T | null;
  /**
   * Cards that could not stay on their line because the references above them
   * were too close together. They are counted and listed instead of drawn far
   * from the lines they belong to.
   */
  readonly crowded: readonly T[];
}

/** One card's worth of height, in px. The rail draws every card the same size. */
export const RAIL_CARD_HEIGHT = 52;

/** The least distance between two cards, in px. */
export const RAIL_CARD_GAP = 8;

/**
 * How far a card may be pushed before it stops being "on its line", in px.
 *
 * A few pixels is the space between two references on adjacent lines; more than
 * that and the card would point at the wrong sentence.
 */
export const RAIL_MAX_DRIFT = 28;

/**
 * Places every reference, or says why it is not drawn.
 *
 * The window is `[0, height]`. Positions inside `[-overscan, height + overscan]`
 * are candidates; everything else is counted above or below. Candidates are
 * walked in line order and each card is pushed below the previous one when they
 * would overlap; a card pushed further than `maxDrift` is crowded, and crowded
 * cards do not push the next one — one crowded card must not shove a whole
 * column off its lines.
 *
 * @param positions - References with their line positions, in line order.
 * @param options - The window and the card's measurements.
 * @returns What to draw and what can only be counted.
 */
export const layoutReferences = <T>(
  positions: readonly RailPosition<T>[],
  options: RailLayoutOptions,
): RailLayout<T> => {
  const { height, cardHeight, gap, overscan, maxDrift } = options;
  const cards: RailCard<T>[] = [];
  let above = 0;
  let aboveItem: T | null = null;
  let below = 0;
  let belowItem: T | null = null;
  const crowded: T[] = [];
  let previousBottom: number | null = null;

  for (const position of positions) {
    if (position.top < -overscan) {
      above += 1;
      aboveItem = position.item;
      continue;
    }
    if (position.top > height + overscan) {
      below += 1;
      // The first one below the window is the nearest: positions are in line
      // order, so the rest are further away still.
      belowItem ??= position.item;
      continue;
    }
    const top: number =
      previousBottom === null ? position.top : Math.max(position.top, previousBottom + gap);
    if (top - position.top > maxDrift) {
      crowded.push(position.item);
      continue;
    }
    cards.push({ item: position.item, top });
    previousBottom = top + cardHeight;
  }

  return { cards, above, aboveItem, below, belowItem, crowded };
};

/**
 * Places paragraph-sized material groups without letting them overlap.
 *
 * The arithmetic is the same as {@link layoutReferences}, except each item has
 * its own height. A group is allowed to drift only far enough to clear the one
 * above it; beyond that it is counted rather than drawn away from its paragraph.
 *
 * @param positions - Groups with their paragraph line positions and heights.
 * @param options - The window and the allowed drift.
 * @returns What to draw and what can only be counted.
 */
export const layoutMaterialGroups = <T>(
  positions: readonly GroupRailPosition<T>[],
  options: Omit<RailLayoutOptions, 'cardHeight'>,
): RailLayout<T> => {
  const { height, gap, overscan, maxDrift } = options;
  const cards: RailCard<T>[] = [];
  let above = 0;
  let aboveItem: T | null = null;
  let below = 0;
  let belowItem: T | null = null;
  const crowded: T[] = [];
  let previousBottom: number | null = null;

  for (const position of positions) {
    if (position.top < -overscan) {
      above += 1;
      aboveItem = position.item;
      continue;
    }
    if (position.top > height + overscan) {
      below += 1;
      belowItem ??= position.item;
      continue;
    }
    const top: number =
      previousBottom === null ? position.top : Math.max(position.top, previousBottom + gap);
    if (top - position.top > (position.maxDrift ?? maxDrift)) {
      crowded.push(position.item);
      continue;
    }
    cards.push({ item: position.item, top });
    previousBottom = top + position.height;
  }

  return { cards, above, aboveItem, below, belowItem, crowded };
};
