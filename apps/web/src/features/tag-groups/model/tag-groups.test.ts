import { describe, expect, it } from 'vitest';
import {
  flatTags,
  groupRenames,
  parseTagGroupProposals,
  usedNamespaces,
  type TagGroupProposal,
} from './tag-groups';

const VOCABULARY = [
  { name: '读书', count: 6 },
  { name: '读书/技术', count: 3 },
  { name: '方法', count: 5 },
  { name: '复盘', count: 4 },
  { name: '工作', count: 2 },
  { name: '读书/方法', count: 1 },
];

describe('flatTags', () => {
  it('offers the tags that carry no namespace, most used first', () => {
    /*
     * A tag that already has a namespace was grouped by the user once: re-sorting
     * that decision is not what "提一提层级" asks for.
     */
    expect(flatTags(VOCABULARY)).toEqual([
      { name: '读书', count: 6 },
      { name: '方法', count: 5 },
      { name: '复盘', count: 4 },
      { name: '工作', count: 2 },
    ]);
  });

  it('leaves out a tag with no name at all', () => {
    expect(flatTags([{ name: '', count: 1 }])).toEqual([]);
  });
});

describe('usedNamespaces', () => {
  it('names the words the user has already grouped under', () => {
    // So the agent reuses `读书` rather than inventing a synonym for it.
    expect(usedNamespaces(VOCABULARY)).toEqual(['读书']);
  });

  it('says nothing when nothing is grouped yet', () => {
    expect(usedNamespaces([{ name: '方法', count: 1 }])).toEqual([]);
  });
});

describe('parseTagGroupProposals', () => {
  const known = ['读书', '方法', '复盘', '工作'];

  it('keeps a group that names tags that were sent', () => {
    const answer =
      '{"groups":[{"name":"读书","ids":["方法","复盘"],"why":"都是读同一类东西"}]}';

    expect(parseTagGroupProposals(answer, known)).toEqual([
      { name: '读书', tags: ['方法', '复盘'], why: '都是读同一类东西' },
    ]);
  });

  it('drops what it never sent, and a group left too small', () => {
    const answer = '{"groups":[{"name":"读书","ids":["技术","编的"]}]}';

    expect(parseTagGroupProposals(answer, known)).toEqual([]);
  });

  it('refuses a group that is not one level', () => {
    // A group *is* one namespace: `读书/技术` is the write, not the proposal.
    const answer = '{"groups":[{"name":"读书/技术","ids":["方法","复盘"]}]}';

    expect(parseTagGroupProposals(answer, known)).toEqual([]);
  });

  it('normalises the name the way the files would get it', () => {
    const answer = '{"groups":[{"name":" #读书 ","ids":["方法","复盘"]}]}';

    expect(parseTagGroupProposals(answer, known)[0]?.name).toBe('读书');
  });

  it('proposes nothing when the agent found nothing', () => {
    expect(parseTagGroupProposals('{"groups":[]}', known)).toEqual([]);
    expect(parseTagGroupProposals('看不出哪几个是一类。', known)).toEqual([]);
  });
});

describe('groupRenames', () => {
  const proposal: TagGroupProposal = {
    name: '读书',
    tags: ['技术', '方法'],
    why: '',
  };

  it('writes each tag under the namespace', () => {
    expect(groupRenames(proposal)).toEqual([
      { from: '技术', to: '读书/技术' },
      { from: '方法', to: '读书/方法' },
    ]);
  });

  it('leaves a tag that is already there alone', () => {
    // A rename to itself is a write that changes nothing.
    expect(groupRenames({ name: '读书', tags: ['读书/技术'], why: '' })).toEqual([]);
  });
});
