import { describe, expect, it } from 'vitest';
import { suggestTagsPrompt } from './suggest-tags-prompt';

describe('suggestTagsPrompt', () => {
  it('carries the entry through unchanged', () => {
    const prompt = suggestTagsPrompt.build({ content: '读完《人月神话》 #阅读', vocabulary: [] });

    expect(prompt).toContain('读完《人月神话》 #阅读');
  });

  it('asks for a JSON array and nothing else', () => {
    const prompt = suggestTagsPrompt.build({ content: 'x', vocabulary: [] });

    expect(prompt).toContain('只输出一个 JSON 字符串数组');
    expect(prompt).toContain('不要代码围栏');
  });

  it('passes the existing vocabulary so tags do not fragment', () => {
    const prompt = suggestTagsPrompt.build({ content: 'x', vocabulary: ['工作', '阅读'] });

    // Without this an agent invents a new synonym for every capture.
    expect(prompt).toContain('工作、阅读');
    expect(prompt).toContain('优先复用');
  });

  it('says so when the user has no vocabulary yet', () => {
    expect(suggestTagsPrompt.build({ content: 'x', vocabulary: [] })).toContain('没有任何标签');
  });
});
