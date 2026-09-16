import { describe, expect, it } from 'vitest';
import { findNeighbourhood, type NeighbourhoodDocument } from './neighbourhood.ts';

const doc = (
  id: string,
  fields: Partial<NeighbourhoodDocument> = {},
): NeighbourhoodDocument => ({
  id,
  title: id,
  day: '2026-09-01',
  tags: [],
  targets: [],
  backlinks: [],
  ...fields,
});

describe('findNeighbourhood', () => {
  it('reaches what shares a tag with a seed', () => {
    const documents = [
      doc('journal:a', { tags: ['间隔重复'] }),
      doc('note:b', { tags: ['间隔重复'], day: '' }),
      doc('journal:c', { tags: ['购物'] }),
    ];

    const neighbours = findNeighbourhood(['journal:a'], documents);

    expect(neighbours).toEqual([
      { id: 'note:b', score: 3, sharedTags: ['间隔重复'], linked: false },
    ]);
  });

  it('reaches both ends of a link, in either direction', () => {
    const documents = [
      doc('journal:a', { targets: ['note:x'] }),
      doc('note:x', { day: '' }),
      doc('note:y', { day: '', backlinks: ['journal:a'] }),
    ];

    const neighbours = findNeighbourhood(['journal:a'], documents);

    // A link the user made is a stronger statement than a shared word.
    expect(neighbours.map((neighbour) => [neighbour.id, neighbour.linked])).toEqual([
      ['note:x', true],
      ['note:y', true],
    ]);
  });

  it('reaches what both point at', () => {
    const documents = [
      doc('journal:a', { targets: ['note:core'] }),
      doc('journal:b', { targets: ['note:core'] }),
    ];

    expect(findNeighbourhood(['journal:a'], documents)).toEqual([
      { id: 'journal:b', score: 2, sharedTags: [], linked: false },
    ]);
  });

  it('never offers a seed back', () => {
    const documents = [doc('journal:a', { tags: ['x'] }), doc('journal:b', { tags: ['x'] })];

    expect(findNeighbourhood(['journal:a', 'journal:b'], documents)).toEqual([]);
  });

  it('leaves out what has no connection at all', () => {
    const documents = [doc('journal:a', { tags: ['x'] }), doc('journal:c', { tags: ['y'] })];

    expect(findNeighbourhood(['journal:a'], documents)).toEqual([]);
  });

  it('offers the strongest first, and stops at the cap', () => {
    const documents = [
      doc('journal:a', { tags: ['x'] }),
      doc('journal:one', { tags: ['x'] }),
      doc('journal:two', { tags: ['x'], targets: ['journal:a'] }),
      doc('journal:three', { tags: ['x'], targets: ['journal:a'], backlinks: ['journal:a'] }),
    ];

    expect(findNeighbourhood(['journal:a'], documents, { limit: 2 }).map((n) => n.id)).toEqual([
      'journal:three',
      'journal:two',
    ]);
  });

  it('answers with nothing when there is nothing to expand from', () => {
    expect(findNeighbourhood([], [doc('journal:a')])).toEqual([]);
  });
});
