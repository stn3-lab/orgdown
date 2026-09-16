import { describe, expect, it } from 'vitest';
import {
  clusterHref,
  clusterQueries,
  clusterViews,
  membershipLabel,
  mergeMembers,
  parseClusterKey,
} from './cluster';

describe('parseClusterKey', () => {
  it('reads a name the way a note spells it', () => {
    // A leading `#` is how the name appears in the file, and asking for a
    // cluster should not require knowing that the address is not the spelling.
    expect(parseClusterKey('#工作/项目A')).toBe('工作/项目A');
    expect(parseClusterKey('  项目A  ')).toBe('项目A');
    // A trailing slash is a path prefix, not a name.
    expect(parseClusterKey('工作/')).toBe('工作');
  });

  it('refuses what is not a name', () => {
    expect(parseClusterKey(null)).toBeNull();
    expect(parseClusterKey('')).toBeNull();
    expect(parseClusterKey('   ')).toBeNull();
    expect(parseClusterKey('#')).toBeNull();
  });
});

describe('clusterQueries', () => {
  it('asks the two questions the query language already answers', () => {
    // No new mechanism: `tag:` matches the namespace and what is written under
    // it, `link:` matches what points at the note with that name.
    expect(clusterQueries('工作/项目A')).toEqual({
      byTag: 'tag:工作/项目A',
      // A note's name cannot contain a slash (`noteSlug` turns one into a dash
      // and `parseNotePath` refuses a directory), so the link half asks about
      // the name a note can actually have.
      byLink: 'link:项目A',
    });
  });

  it('addresses a cluster so it can be linked to', () => {
    expect(clusterHref('工作/项目A')).toBe('/clusters?key=%E5%B7%A5%E4%BD%9C%2F%E9%A1%B9%E7%9B%AEA');
  });
});

describe('mergeMembers', () => {
  it('counts a document that belongs both ways once', () => {
    const tagged = [{ id: 'a' }, { id: 'b' }];
    const linked = [{ id: 'b' }, { id: 'c' }];

    expect(mergeMembers(tagged, linked, (item) => item.id)).toEqual([
      { member: { id: 'a' }, via: 'tag' },
      { member: { id: 'b' }, via: 'both' },
      { member: { id: 'c' }, via: 'link' },
    ]);
  });

  it('keeps the tagged half first, so the order does not depend on which query answered', () => {
    expect(mergeMembers([{ id: 'z' }], [{ id: 'a' }], (item) => item.id).map((m) => m.member.id)).toEqual([
      'z',
      'a',
    ]);
  });

  it('says how a document belongs', () => {
    expect(membershipLabel('tag')).toBe('带这个标签');
    expect(membershipLabel('link')).toBe('指到这篇笔记');
    expect(membershipLabel('both')).toBe('标签 + 链接');
  });
});

describe('clusterViews', () => {
  it('collects the views that mention the name', () => {
    const views = [
      { name: '项目A 未完成', query: 'tag:工作/项目A todo:open' },
      { name: '读书笔记', query: 'tag:读书' },
      { name: '提到项目A的', query: 'link:工作/项目A' },
    ];

    // A view is a query with a name, so "this cluster's views" is the views
    // whose query mentions the cluster — no new record (`F-OE-013` US6).
    expect(clusterViews(views, '工作/项目A').map((view) => view.name)).toEqual([
      '项目A 未完成',
      '提到项目A的',
    ]);
  });
});
