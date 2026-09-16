import { describe, expect, it } from 'vitest';
import { searchTermsOf } from './search-terms';

describe('searchTermsOf', () => {
  it('takes the question marks and the asking away, and keeps the subject', () => {
    // The bug this exists for: the whole sentence is a phrase nobody wrote.
    const terms = searchTermsOf('复盘怎么安排？');

    expect(terms[0]).toBe('复盘安排');
    expect(terms).toContain('复盘');
    expect(terms).toContain('安排');
    expect(terms.join(' ')).not.toContain('怎么');
  });

  it('prefers the words a sentence is made of when they are separated', () => {
    const terms = searchTermsOf('What did I write about interval repetition?');

    // Whole words, not substrings of each other: `interval` must not lose its
    // `in` to the stop word of the same spelling.
    expect(terms).toEqual(['write', 'interval', 'repetition']);
    expect(terms.join(' ')).not.toContain('what');
  });

  it('keeps the subject when the question is only its subject', () => {
    expect(searchTermsOf('间隔重复')).toEqual(['间隔重复', '间隔', '重复']);
  });

  it('answers with nothing when the question only asks', () => {
    // "What is it?" names nothing, so the caller searches what was typed.
    expect(searchTermsOf('这是什么？')).toEqual([]);
    expect(searchTermsOf('？')).toEqual([]);
    expect(searchTermsOf('   ')).toEqual([]);
  });

  it('drops punctuation inside the question too', () => {
    const terms = searchTermsOf('复盘，以及「安排」这件事');

    expect(terms).toContain('复盘');
    expect(terms.join('')).not.toContain('，');
    expect(terms.join('')).not.toContain('「');
  });

  it('stops before a question turns into a scan of everything', () => {
    const terms = searchTermsOf('复盘 安排 复盘 时间表 下周 计划 回顾 总结 目标');

    expect(terms.length).toBeLessThanOrEqual(4);
  });

  it('does not offer a single character as a word', () => {
    expect(searchTermsOf('复盘 的 计划 里 与 目标')).not.toContain('的');
    expect(searchTermsOf('复盘 的 计划 里 与 目标')).not.toContain('里');
  });
});
