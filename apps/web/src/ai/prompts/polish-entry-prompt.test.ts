import { describe, expect, it } from 'vitest';
import { polishEntryPrompt } from './polish-entry-prompt';

describe('polishEntryPrompt', () => {
  it('carries the entry text through unchanged', () => {
    const prompt = polishEntryPrompt.build({ content: '- [ ] 给妈妈打电话 #家务' });

    expect(prompt).toContain('- [ ] 给妈妈打电话 #家务');
  });

  it('says that only the entry itself may come back', () => {
    // The answer is written straight back into the user's note, so a chatty
    // reply would become their data.
    const prompt = polishEntryPrompt.build({ content: 'x' });

    expect(prompt).toContain('只输出改写后的条目本身');
    expect(prompt).toContain('不要任何解释');
  });

  it('asks for the markup and the language to survive', () => {
    const prompt = polishEntryPrompt.build({ content: 'x' });

    expect(prompt).toContain('保留原有的 Org Mode 标记');
    expect(prompt).toContain('保持原文的语言');
  });

  it('is identified and versioned, so an output can be traced to it', () => {
    expect(polishEntryPrompt.id).toBe('polish-entry');
    expect(polishEntryPrompt.version).not.toBe('');
  });
});
