import { describe, expect, it } from 'vitest';
import { extractProposedRewrite } from './proposed-rewrite';

describe('extractProposedRewrite', () => {
  it('reads a fenced block with its language tag', () => {
    const answer = ['可以这样写：', '', '```org', '- [ ] 买燕麦奶', '```', '', '保留了复选框。'].join(
      '\n',
    );

    expect(extractProposedRewrite(answer)).toBe('- [ ] 买燕麦奶');
  });

  it('reads a block with no language tag', () => {
    expect(extractProposedRewrite('```\n新的一版\n```')).toBe('新的一版');
  });

  it('accepts tildes as well as backticks', () => {
    expect(extractProposedRewrite('~~~\n另一版\n~~~')).toBe('另一版');
  });

  it('answers null when the reply is only an opinion', () => {
    // "这个论证完整吗？" is a question, not a rewrite request.
    expect(extractProposedRewrite('中间少了一步推导。')).toBeNull();
  });

  it('answers null for an empty block', () => {
    expect(extractProposedRewrite('```\n```')).toBeNull();
  });

  it('does not treat an unterminated block as a rewrite', () => {
    expect(extractProposedRewrite('```\n这里没有结束')).toBeNull();
  });

  it('is not closed by a different marker', () => {
    expect(extractProposedRewrite('```\ntext\n~~~')).toBeNull();
  });

  it('keeps inner blank lines, which are part of the text', () => {
    expect(extractProposedRewrite('```\n第一段\n\n第二段\n```')).toBe('第一段\n\n第二段');
  });
});
