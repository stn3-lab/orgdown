import { describe, expect, it } from 'vitest';
import { applyRanking, parseRanking } from './parse-ranking';

describe('parseRanking', () => {
  it('reads the rows the prompt asked for', () => {
    const answer = ['3. 直接回答了这件事', '1. 只是顺带提到'].join('\n');

    expect(parseRanking(answer, 3)).toEqual([
      { index: 2, reason: '直接回答了这件事' },
      { index: 0, reason: '只是顺带提到' },
    ]);
  });

  it('tolerates the punctuation people and models type', () => {
    expect(parseRanking('- 2、因为…\n* 1) 也相关', 2)).toEqual([
      { index: 1, reason: '因为…' },
      { index: 0, reason: '也相关' },
    ]);
  });

  it('ignores a number that is out of range or repeated', () => {
    // Nonsense is ignored rather than obeyed: the caller still has every item.
    expect(parseRanking(['9. 不存在', '1. 好的', '1. 又来一次', '零'].join('\n'), 2)).toEqual([
      { index: 0, reason: '好的' },
    ]);
  });

  it('takes "none of these" as an answer', () => {
    expect(parseRanking('没有', 3)).toEqual([]);
    expect(parseRanking('没有。', 3)).toEqual([]);
  });

  it('answers nothing for prose that is not a ranking', () => {
    expect(parseRanking('这几条都和间隔重复有关，建议按时间读。', 3)).toEqual([]);
  });

  it('accepts a row with no reason, because the order still says something', () => {
    expect(parseRanking('2.', 3)).toEqual([{ index: 1, reason: '' }]);
  });
});

describe('applyRanking', () => {
  const items = ['a', 'b', 'c'];

  it('puts the ranked ones first and keeps the rest', () => {
    // A ranking is a reordering, never a filter: a model that forgot half the
    // list must not be able to hide half the user's notes.
    expect(applyRanking(items, parseRanking('3. 最相关\n1. 也相关', 3))).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('keeps the original order when there is no ranking', () => {
    expect(applyRanking(items, [])).toEqual(['a', 'b', 'c']);
  });

  it('keeps the original order when the agent found nothing relevant', () => {
    expect(applyRanking(items, parseRanking('没有', 3))).toEqual(['a', 'b', 'c']);
  });
});
