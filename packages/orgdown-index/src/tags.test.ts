import { describe, expect, it } from 'vitest';
import { buildTagIndex, buildTagTree, type TagSummary } from './tags.ts';

describe('buildTagIndex', () => {
  it('counts how many entries carry each tag', () => {
    const index = buildTagIndex([
      { entryId: 'a', tags: [{ name: 'work', token: '#work' }] },
      { entryId: 'b', tags: [{ name: 'work', token: '#work' }, { name: 'idea', token: '#idea' }] },
    ]);

    expect(index.tags).toEqual([
      { name: 'work', token: '#work', count: 2 },
      { name: 'idea', token: '#idea', count: 1 },
    ]);
    expect(index.size).toBe(2);
  });

  it('counts a tag used twice in one entry once', () => {
    const index = buildTagIndex([
      {
        entryId: 'a',
        // The extractor already dedupes, but the index must not depend on that.
        tags: [
          { name: 'work', token: '#work' },
          { name: 'work', token: '#work' },
        ],
      },
    ]);

    expect(index.tags[0].count).toBe(1);
  });

  it('keeps a spelling that can be searched for', () => {
    const index = buildTagIndex([
      { entryId: 'a', tags: [{ name: 'work', token: ':work' }] },
    ]);

    // `#work` would not match this entry, so the token has to survive.
    expect(index.tags[0].token).toBe(':work');
  });

  it('sorts by count, then alphabetically so rebuilds are stable', () => {
    const index = buildTagIndex([
      { entryId: 'a', tags: [{ name: 'zebra', token: '#zebra' }, { name: 'apple', token: '#apple' }] },
      { entryId: 'b', tags: [{ name: 'zebra', token: '#zebra' }] },
    ]);

    expect(index.tags.map((tag) => tag.name)).toEqual(['zebra', 'apple']);
  });

  it('returns nothing for a workspace without tags', () => {
    expect(buildTagIndex([])).toEqual({ tags: [], size: 0 });
  });
});

describe('buildTagTree', () => {
  const summary = (name: string, count: number): TagSummary => ({
    name,
    token: `#${name}`,
    count,
  });

  it('nests a namespaced tag under the namespace it was written in', () => {
    const tree = buildTagTree([summary('读书/技术', 3), summary('读书/方法', 2), summary('工作', 5)]);

    expect(tree.map((node) => node.name)).toEqual(['工作', '读书']);
    expect(tree[1]?.segment).toBe('读书');
    expect(tree[1]?.children.map((node) => node.name)).toEqual(['读书/技术', '读书/方法']);
    /* A child row shows the last segment, because the parent already says the rest. */
    expect(tree[1]?.children[0]?.segment).toBe('技术');
  });

  it('adds up what the tag finds, and says how much of it was written', () => {
    const tree = buildTagTree([summary('读书', 1), summary('读书/技术', 3)]);
    const parent = tree[0];

    // Following `tag:读书` finds both, so the row's number is what it finds.
    expect(parent?.total).toBe(4);
    expect(parent?.own).toBe(1);
    expect(parent?.children[0]?.total).toBe(3);
    expect(parent?.children[0]?.own).toBe(3);
  });

  it('keeps a namespace nobody wrote, with nothing of its own', () => {
    const tree = buildTagTree([summary('读书/技术', 3)]);

    // The namespace is how the user grouped their tags; hiding it would put
    // `读书/技术` at the top level as if it were a word of its own.
    expect(tree[0]?.name).toBe('读书');
    expect(tree[0]?.own).toBe(0);
    expect(tree[0]?.total).toBe(3);
  });

  it('nests as deep as the names go', () => {
    const tree = buildTagTree([summary('a/b/c', 1)]);

    expect(tree[0]?.name).toBe('a');
    expect(tree[0]?.children[0]?.name).toBe('a/b');
    expect(tree[0]?.children[0]?.children[0]?.name).toBe('a/b/c');
  });

  it('orders by what the row finds, then by name', () => {
    const tree = buildTagTree([
      summary('zebra', 2),
      summary('apple/one', 1),
      summary('apple/two', 1),
      summary('apple', 1),
    ]);

    // `apple` finds three and `zebra` finds two; equal counts fall back to name.
    expect(tree.map((node) => node.name)).toEqual(['apple', 'zebra']);
    expect(tree[0]?.children.map((node) => node.name)).toEqual(['apple/one', 'apple/two']);
  });

  it('leaves a tag without a namespace at the top level', () => {
    const tree = buildTagTree([summary('work', 2)]);

    expect(tree).toEqual([
      { name: 'work', segment: 'work', own: 2, total: 2, children: [] },
    ]);
  });

  it('says nothing about names that are nothing but slashes', () => {
    expect(buildTagTree([summary('/', 1), summary('//', 2)])).toEqual([]);
    expect(buildTagTree([])).toEqual([]);
  });
});
