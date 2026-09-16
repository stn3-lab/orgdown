import { describe, expect, it } from 'vitest';
import { readGroupAnswer, readIdAnswer } from './id-answer';

describe('readIdAnswer', () => {
  it('keeps only the ids that were sent, once each', () => {
    const answer = '{"picks":[{"id":"a","why":"是的"},{"id":"z","why":"编的"},{"id":"a"}]}';

    expect(readIdAnswer(answer, { key: 'picks', knownIds: ['a', 'b'], limit: 5 })).toEqual([
      { id: 'a', why: '是的', extra: {} },
    ]);
  });

  it('proposes nothing for prose, an empty answer or the wrong shape', () => {
    const options = { key: 'picks', knownIds: ['a'], limit: 5 };

    expect(readIdAnswer('看不出关联。', options)).toEqual([]);
    expect(readIdAnswer('', options)).toEqual([]);
    expect(readIdAnswer('{"groups":[]}', options)).toEqual([]);
  });
});

describe('readGroupAnswer', () => {
  const options = { key: 'groups', knownIds: ['技术', '方法', '工作'], maxGroups: 3 };

  it('keeps a group that names things that were sent', () => {
    const answer =
      '{"groups":[{"name":"读书","ids":["技术","方法"],"why":"都在讲同一件事"}]}';

    expect(readGroupAnswer(answer, options)).toEqual([
      { name: '读书', ids: ['技术', '方法'], why: '都在讲同一件事' },
    ]);
  });

  it('drops the ids it never sent, and a group left too small', () => {
    /*
     * The rule every proposal in this product follows (`ADR-0036`): an answer
     * may only name what the program handed over. A group that loses its members
     * to that filter is not a proposal the user can act on.
     */
    const answer =
      '{"groups":[{"name":"读书","ids":["技术","不存在"]},{"name":"编的","ids":["也没有"]}]}';

    expect(readGroupAnswer(answer, options)).toEqual([]);
  });

  it('keeps a group of one only when the caller asks for so few', () => {
    const answer = '{"groups":[{"name":"读书","ids":["技术"]}]}';

    expect(readGroupAnswer(answer, options)).toEqual([]);
    expect(readGroupAnswer(answer, { ...options, minIds: 1 })).toEqual([
      { name: '读书', ids: ['技术'], why: '' },
    ]);
  });

  it('needs a label, and caps how many groups come back', () => {
    const answer =
      '{"groups":[{"name":"  ","ids":["技术","方法"]},{"name":"一","ids":["技术","方法"]},{"name":"二","ids":["技术","工作"]},{"name":"三","ids":["方法","工作"]}]}';

    expect(readGroupAnswer(answer, options).map((group) => group.name)).toEqual(['一', '二', '三']);
  });

  it('reads a fenced answer, the way a model usually sends one', () => {
    const answer = '好的：\n```json\n{"groups":[{"name":"读书","ids":["技术","方法"]}]}\n```';

    expect(readGroupAnswer(answer, options)).toHaveLength(1);
  });
});
