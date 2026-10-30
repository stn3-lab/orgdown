import { describe, expect, it } from 'vitest';
import {
  layoutReferences,
  RAIL_CARD_GAP,
  RAIL_CARD_HEIGHT,
  RAIL_MAX_DRIFT,
} from './reference-rail';

/** The window every case is drawn in, unless it says otherwise. */
const options = {
  height: 400,
  cardHeight: RAIL_CARD_HEIGHT,
  gap: RAIL_CARD_GAP,
  overscan: 400,
  maxDrift: RAIL_MAX_DRIFT,
};

/** One reference at one distance from the rail's top. */
const at = (id: string, top: number): { item: string; top: number } => ({ item: id, top });

describe('layoutReferences', () => {
  it('puts a card on the line that quotes it', () => {
    expect(layoutReferences([at('a', 120)], options).cards).toEqual([
      { item: 'a', top: 120 },
    ]);
  });

  it('leaves a gap between two cards that would overlap', () => {
    // 40px apart: the card below moves 20px, still within `maxDrift`.
    const { cards } = layoutReferences([at('a', 120), at('b', 160)], options);

    expect(cards).toEqual([
      { item: 'a', top: 120 },
      { item: 'b', top: 120 + RAIL_CARD_HEIGHT + RAIL_CARD_GAP },
    ]);
  });

  it('does not push a card that already has room', () => {
    const { cards } = layoutReferences([at('a', 120), at('b', 220)], options);

    expect(cards).toEqual([{ item: 'a', top: 120 }, { item: 'b', top: 220 }]);
  });

  /*
   * A card pushed past `maxDrift` no longer points at its sentence, so it is
   * counted instead — and it must not push the next one, or one crowded card
   * would shove the rest of the column off its lines.
   */
  it('counts a card it would have to push too far', () => {
    const { cards, crowded } = layoutReferences([at('a', 120), at('b', 122)], {
      ...options,
      maxDrift: 4,
    });

    expect(cards).toEqual([{ item: 'a', top: 120 }]);
    expect(crowded).toEqual(['b']);
  });

  it('counts the references outside the window', () => {
    const layout = layoutReferences(
      [at('above', -500), at('visible', 100), at('below', 900)],
      options,
    );

    expect(layout.cards).toEqual([{ item: 'visible', top: 100 }]);
    expect(layout.above).toBe(1);
    expect(layout.aboveItem).toBe('above');
    expect(layout.below).toBe(1);
    expect(layout.belowItem).toBe('below');
  });

  it('offers the nearest reference on each side, not the furthest', () => {
    const layout = layoutReferences(
      [at('a', -500), at('b', -450), at('c', 900), at('d', 950)],
      options,
    );

    expect(layout.aboveItem).toBe('b');
    expect(layout.belowItem).toBe('c');
  });

  it('marks the reference nearest the middle of the window', () => {
    const layout = layoutReferences([at('a', 40), at('b', 210), at('c', 380)], options);

    expect(layout.active).toBe('b');
  });

  /*
   * The mark says what is being read. A reference counted off the window is not
   * on screen, so marking it would light nothing.
   */
  it('marks nothing when no card is drawn', () => {
    const layout = layoutReferences([at('above', -500)], options);

    expect(layout.cards).toEqual([]);
    expect(layout.active).toBeNull();
  });

  it('draws nothing for no references', () => {
    expect(layoutReferences([], options)).toEqual({
      cards: [],
      above: 0,
      aboveItem: null,
      below: 0,
      belowItem: null,
      crowded: [],
      active: null,
    });
  });
});
