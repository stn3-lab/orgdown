import { describe, expect, it } from 'vitest';
import { rankResultsPrompt } from './rank-results-prompt';

const candidates = [
  { n: 1, title: '2026-09-07 09:15', snippet: '间隔重复比临时抱佛脚省时间' },
  { n: 2, title: '间隔重复', snippet: '忘记不是失败' },
];

describe('rankResultsPrompt', () => {
  it('numbers the candidates and shows what matched', () => {
    const prompt = rankResultsPrompt.build({ query: '间隔重复', candidates });

    expect(prompt).toContain('搜索：间隔重复');
    expect(prompt).toContain('1. 2026-09-07 09:15');
    expect(prompt).toContain('间隔重复比临时抱佛脚省时间');
    expect(prompt).toContain('2. 间隔重复');
  });

  it('asks for a numbered list with a reason, and nothing else', () => {
    const prompt = rankResultsPrompt.build({ query: 'x', candidates });

    // The interface reads the numbers back; anything else in the answer is
    // something it would have to ignore.
    expect(prompt).toContain('编号. 一句话理由');
    expect(prompt).toContain('不要写别的内容');
  });

  it('tells the agent that some candidates do not contain the query', () => {
    /*
     * Half the value of looking past the hits: a document reached through a tag
     * or a link is not a mistake in the list, and the agent has to know that.
     */
    const prompt = rankResultsPrompt.build({ query: 'x', candidates });

    expect(prompt).toContain('并不包含');
    expect(prompt).toContain('标签或链接');
  });

  it('says that leaving something out is allowed', () => {
    // The caller appends what the agent did not mention, so omission means
    // "not prominent" rather than "gone".
    const prompt = rankResultsPrompt.build({ query: 'x', candidates });

    expect(prompt).toContain('不要列');
    expect(prompt).toContain('没有');
  });
});
