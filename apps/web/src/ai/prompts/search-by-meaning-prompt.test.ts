import { describe, expect, it } from 'vitest';
import { searchByMeaningPrompt } from './search-by-meaning-prompt';

const candidates = [
  { n: 1, title: '2026-09-07 09:15', snippet: '间隔重复比临时抱佛脚省时间' },
  { n: 2, title: '间隔重复', snippet: '忘记不是失败' },
];

describe('searchByMeaningPrompt', () => {
  it('shows the query and the whole index, numbered', () => {
    const prompt = searchByMeaningPrompt.build({ query: '拖延', candidates });

    expect(prompt).toContain('搜索：拖延');
    expect(prompt).toContain('1. 2026-09-07 09:15');
    expect(prompt).toContain('2. 间隔重复');
    // The index is what is sent — there were no hits to send instead.
    expect(prompt).toContain('工作区索引：');
  });

  it('asks for meaning rather than words', () => {
    const prompt = searchByMeaningPrompt.build({ query: 'x', candidates });

    expect(prompt).toContain('只按"意思上是否贴近"判断');
    // Synonyms and rephrasings are the whole reason this prompt exists.
    expect(prompt).toContain('同义词');
  });

  it('asks for a numbered list with a reason, and nothing else', () => {
    const prompt = searchByMeaningPrompt.build({ query: 'x', candidates });

    // The same answer shape the ranking uses, read by the same parser.
    expect(prompt).toContain('编号. 一句话理由');
    expect(prompt).toContain('不要写别的内容');
  });

  it('keeps the list short, and allows "nothing"', () => {
    const prompt = searchByMeaningPrompt.build({ query: 'x', candidates });

    // A prose answer of twenty plausible rows would be a listing of the
    // workspace, which is what the user already has.
    expect(prompt).toContain('最多 5 条');
    expect(prompt).toContain('没有');
  });
});
