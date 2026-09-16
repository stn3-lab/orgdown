import { describe, expect, it } from 'vitest';
import { findRelated, type RelatedCandidate } from './related.ts';

/**
 * Builds a candidate fixture.
 * @param entryId - Identifier.
 * @param overrides - Fields to vary.
 * @returns The candidate.
 */
const candidate = (
  entryId: string,
  overrides: Partial<RelatedCandidate> = {},
): RelatedCandidate => ({
  entryId,
  day: '2026-09-01',
  tags: [],
  references: [],
  headline: `headline ${entryId}`,
  ...overrides,
});

const TODAY = '2026-09-13';

describe('findRelated', () => {
  it('suggests entries that share a tag, and says why', () => {
    const target = candidate('a', { tags: ['work'] });

    const related = findRelated(target, [candidate('b', { tags: ['work'] })], { today: TODAY });

    expect(related).toHaveLength(1);
    expect(related[0].entryId).toBe('b');
    expect(related[0].reason).toContain('共同标签 #work');
  });

  it('ignores entries with nothing in common', () => {
    const target = candidate('a', { tags: ['work'] });

    expect(findRelated(target, [candidate('b', { tags: ['home'] })], { today: TODAY })).toEqual([]);
  });

  it('never suggests the entry itself', () => {
    const target = candidate('a', { tags: ['work'] });

    expect(findRelated(target, [candidate('a', { tags: ['work'] })], { today: TODAY })).toEqual([]);
  });

  it('ranks a shared tag above a shared reference', () => {
    const target = candidate('a', { tags: ['work'], references: ['orgdown://journal/x'] });
    const sharedTag = candidate('tagged', { tags: ['work'] });
    const sharedReference = candidate('referenced', { references: ['orgdown://journal/x'] });

    const related = findRelated(target, [sharedReference, sharedTag], { today: TODAY });

    // A tag is something the user typed deliberately; a reference is closer to
    // incidental, so it counts for less.
    expect(related.map((entry) => entry.entryId)).toEqual(['tagged', 'referenced']);
  });

  it('adds a nudge for something written long ago', () => {
    const target = candidate('a', { tags: ['work'], day: TODAY });
    const recent = candidate('recent', { tags: ['work'], day: '2026-09-10' });
    const stale = candidate('stale', { tags: ['work'], day: '2026-01-01' });

    const related = findRelated(target, [recent, stale], { today: TODAY });

    expect(related[0].entryId).toBe('stale');
    expect(related[0].reason).toContain('久未回顾');
    expect(related[1].reason).not.toContain('久未回顾');
  });

  it('describes a reference-only match differently', () => {
    const target = candidate('a', { references: ['orgdown://journal/x'] });

    const related = findRelated(
      target,
      [candidate('b', { references: ['orgdown://journal/x'] })],
      { today: TODAY },
    );

    expect(related[0].reason).toContain('引用了同一处');
  });

  it('respects the limit and orders strongest first', () => {
    const target = candidate('a', { tags: ['work', 'idea'] });
    const weak = candidate('weak', { tags: ['work'] });
    const strong = candidate('strong', { tags: ['work', 'idea'] });

    const related = findRelated(target, [weak, strong], { today: TODAY, limit: 1 });

    expect(related.map((entry) => entry.entryId)).toEqual(['strong']);
  });

  it('handles an empty workspace', () => {
    expect(findRelated(candidate('a', { tags: ['x'] }), [], { today: TODAY })).toEqual([]);
  });
});
