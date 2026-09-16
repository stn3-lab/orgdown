import { describe, expect, it } from 'vitest';
import { conversationPrompt, MAX_PROMPT_TURNS } from './conversation-prompt';

describe('conversationPrompt', () => {
  it('carries the entry, the history and the new request', () => {
    const prompt = conversationPrompt.build({
      content: '今天写得很平淡',
      instruction: '写得生动一点',
      transcript: [
        { role: 'user', text: '这段怎么样？' },
        { role: 'agent', text: '可以更具体。' },
      ],
    });

    expect(prompt).toContain('今天写得很平淡');
    expect(prompt).toContain('用户：这段怎么样？');
    expect(prompt).toContain('你：可以更具体。');
    expect(prompt).toContain('用户：写得生动一点');
  });

  it('says so when nothing has been said yet', () => {
    const prompt = conversationPrompt.build({
      content: 'x',
      instruction: '改一下',
      transcript: [],
    });

    expect(prompt).toContain('还没有对话');
    expect(prompt).not.toContain('用户：改一下\n用户：');
  });

  it('drops old turns rather than growing without bound', () => {
    const transcript = Array.from({ length: MAX_PROMPT_TURNS + 4 }, (_, index) => ({
      role: 'user' as const,
      text: `第 ${index} 轮`,
    }));

    const prompt = conversationPrompt.build({ content: 'x', instruction: '继续', transcript });

    expect(prompt).not.toContain('第 0 轮');
    expect(prompt).toContain(`第 ${MAX_PROMPT_TURNS + 3} 轮`);
  });

  it('asks for a rewrite in a fenced block, and allows prose around it', () => {
    const prompt = conversationPrompt.build({ content: 'x', instruction: '改写', transcript: [] });

    // The interface offers the fenced text as a replacement, so the contract has
    // to be stated in the prompt rather than guessed from the answer.
    expect(prompt).toContain('``` 代码块');
    expect(prompt).toContain('块内只有文本本身');
  });
});
