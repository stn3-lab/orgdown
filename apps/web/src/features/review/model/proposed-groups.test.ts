import { describe, expect, it } from 'vitest';
import { MAX_PROPOSED_GROUPS, parseProposedGroups } from './proposed-groups';

const KNOWN = ['a', 'b', 'c', 'd'];

describe('parseProposedGroups', () => {
  it('reads the groups an agent answered with', () => {
    const answer = JSON.stringify({
      groups: [{ ids: ['a', 'b'], title: '间隔重复', reason: '同一个方法的两条记录' }],
    });

    expect(parseProposedGroups(answer, KNOWN)).toEqual([
      { ids: ['a', 'b'], title: '间隔重复', reason: '同一个方法的两条记录' },
    ]);
  });

  it('reads a fenced answer, and one with prose around it', () => {
    const bare = '{"groups":[{"ids":["a","b"],"title":"T","reason":"R"}]}';

    expect(parseProposedGroups(`这是我看出来的：\n\`\`\`json\n${bare}\n\`\`\``, KNOWN)).toHaveLength(1);
    expect(parseProposedGroups(`先说明一下。\n${bare}\n就这些。`, KNOWN)).toHaveLength(1);
  });

  it('drops ids it never sent, rather than showing a record that is not there', () => {
    // A suggestion the user cannot act on is worse than no suggestion: the row
    // would point at nothing.
    const answer = JSON.stringify({
      groups: [
        { ids: ['a', 'invented'], title: 'T', reason: 'R' },
        { ids: ['a', 'invented', 'also-invented'], title: 'T', reason: 'R' },
      ],
    });

    expect(parseProposedGroups(answer, KNOWN)).toEqual([]);
  });

  it('drops a group of one, which is not a group', () => {
    const answer = JSON.stringify({ groups: [{ ids: ['a'], title: 'T', reason: 'R' }] });

    expect(parseProposedGroups(answer, KNOWN)).toEqual([]);
  });

  it('answers with nothing when the agent wrote prose instead of JSON', () => {
    expect(parseProposedGroups('这几条看起来都挺像的，建议你合并一下。', KNOWN)).toEqual([]);
    expect(parseProposedGroups('{"groups": "not an array"}', KNOWN)).toEqual([]);
    expect(parseProposedGroups('{"groups":[{"ids":"a,b"}]}', KNOWN)).toEqual([]);
  });

  it('names a group the agent left unnamed, and keeps its order', () => {
    const answer = JSON.stringify({
      groups: [
        { ids: ['c', 'd'], reason: 'R' },
        { ids: ['a', 'b'], title: '  ', reason: 'R' },
      ],
    });

    expect(parseProposedGroups(answer, KNOWN).map((group) => group.title)).toEqual([
      '未命名的一组',
      '未命名的一组',
    ]);
    expect(parseProposedGroups(answer, KNOWN)[0]?.ids).toEqual(['c', 'd']);
  });

  it('repeats an id once, and keeps at most five groups', () => {
    const answer = JSON.stringify({
      groups: [
        { ids: ['a', 'a', 'b'], title: 'T', reason: 'R' },
        ...Array.from({ length: 8 }, (_, index) => ({
          ids: index % 2 === 0 ? ['a', 'b'] : ['c', 'd'],
          title: `T${index}`,
          reason: 'R',
        })),
      ],
    });
    const groups = parseProposedGroups(answer, KNOWN);

    expect(groups[0]?.ids).toEqual(['a', 'b']);
    expect(groups).toHaveLength(MAX_PROPOSED_GROUPS);
  });
});
