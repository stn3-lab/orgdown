import { describe, expect, it } from 'vitest';
import type { SavedQuery } from '@/shared/lib/settings/workspace-settings';
import {
  findSavedQuery,
  removeSavedQuery,
  savedQueryHref,
  upsertSavedQuery,
} from './saved-queries';

const views: readonly SavedQuery[] = [
  { name: '待整理', query: 'todo:open -tag:archive' },
  { name: '读书', query: 'tag:读书' },
];

describe('upsertSavedQuery', () => {
  it('adds a view at the end', () => {
    expect(upsertSavedQuery(views, { name: '本周', query: 'after:2026-09-07' })).toEqual([
      ...views,
      { name: '本周', query: 'after:2026-09-07' },
    ]);
  });

  it('replaces a view saved under the same name', () => {
    // Saving under a name the user already used means "this is what it is now".
    expect(upsertSavedQuery(views, { name: '待整理', query: 'todo:open' })).toEqual([
      views[1],
      { name: '待整理', query: 'todo:open' },
    ]);
  });

  it('matches names without caring about case or padding', () => {
    expect(upsertSavedQuery(views, { name: ' 读书 ', query: 'tag:reading' })).toEqual([
      views[0],
      { name: '读书', query: 'tag:reading' },
    ]);
  });

  it('keeps the order and section size a view was saved with', () => {
    /*
     * The bug this test was written for: the list operation rebuilt each view
     * from its name and its query, so a view's own order and section size were
     * dropped the moment it was saved — the reader's choice, undone by the act of
     * making it (`ADR-0117`).
     */
    const saved = upsertSavedQuery(views, {
      name: '还没处理',
      query: 'in:journal',
      sort: 'oldest',
      group: 'month',
    });

    expect(saved.at(-1)).toEqual({
      name: '还没处理',
      query: 'in:journal',
      sort: 'oldest',
      group: 'month',
    });
    // A view that asks for neither keeps neither key, rather than gaining
    // `undefined` ones the settings file would write out.
    expect(upsertSavedQuery(views, { name: '全部', query: 'in:journal' }).at(-1)).toEqual({
      name: '全部',
      query: 'in:journal',
    });
  });
});

describe('removeSavedQuery', () => {
  it('removes the named view and leaves the rest alone', () => {
    expect(removeSavedQuery(views, '读书')).toEqual([views[0]]);
  });

  it('does nothing when the name is not there', () => {
    expect(removeSavedQuery(views, '不存在')).toEqual(views);
  });
});

describe('findSavedQuery', () => {
  it('finds the view a query is saved as', () => {
    expect(findSavedQuery(views, ' tag:读书 ')).toEqual(views[1]);
  });

  it('reports nothing for a query nobody saved', () => {
    expect(findSavedQuery(views, 'tag:work')).toBeNull();
  });
});

describe('savedQueryHref', () => {
  it('escapes the query, because operators are punctuation', () => {
    // A raw `tag:读书` in an address would still work, but `-tag:x` and `(` are
    // exactly the characters an address treats specially.
    expect(savedQueryHref('tag:读书 -tag:archive')).toBe(
      '/?q=tag%3A%E8%AF%BB%E4%B9%A6%20-tag%3Aarchive',
    );
  });
});
