import { describe, expect, it } from 'vitest';
import { buildBacklinkIndex } from './backlinks.ts';

describe('buildBacklinkIndex', () => {
  it('maps a target to the documents that reference it', () => {
    const index = buildBacklinkIndex([
      { id: 'a', targets: ['c'] },
      { id: 'b', targets: ['c'] },
    ]);

    expect(index.backlinksFor('c')).toEqual(['a', 'b']);
    expect(index.countFor('c')).toBe(2);
  });

  it('counts a repeated mention once', () => {
    const index = buildBacklinkIndex([{ id: 'a', targets: ['c', 'c'] }]);

    expect(index.countFor('c')).toBe(1);
    expect(index.backlinksFor('c')).toEqual(['a']);
  });

  it('ignores a self-reference', () => {
    const index = buildBacklinkIndex([{ id: 'a', targets: ['a'] }]);

    // Otherwise every entry would claim to be referenced.
    expect(index.countFor('a')).toBe(0);
    expect(index.size).toBe(0);
  });

  it('reports nothing for an unknown or unreferenced target', () => {
    const index = buildBacklinkIndex([{ id: 'a', targets: ['b'] }]);

    expect(index.backlinksFor('zzz')).toEqual([]);
    expect(index.countFor('zzz')).toBe(0);
    // A document that references nothing is simply absent from the graph.
    expect(index.countFor('a')).toBe(0);
  });

  it('handles an empty workspace', () => {
    const index = buildBacklinkIndex([]);

    expect(index.size).toBe(0);
    expect(index.backlinksFor('a')).toEqual([]);
  });

  it('rebuilds to the same result, which is what makes it disposable', () => {
    const documents = [
      { id: 'a', targets: ['c'] },
      { id: 'b', targets: ['c', 'a'] },
    ];

    expect(buildBacklinkIndex(documents).backlinksFor('c')).toEqual(
      buildBacklinkIndex(documents).backlinksFor('c'),
    );
  });
});
