import { describe, expect, it } from 'vitest';
import {
  consolidateEntriesPrompt,
  MAX_CONSOLIDATED_ENTRIES,
} from './consolidate-entries-prompt';

const entries = [
  { day: '2026-09-07', text: '间隔重复比临时抱佛脚省时间' },
  { day: '2026-09-08', text: '试了一周，确实省力' },
];

describe('consolidateEntriesPrompt', () => {
  it('carries every selected entry, with its day', () => {
    const prompt = consolidateEntriesPrompt.build({ entries, instruction: '' });

    expect(prompt).toContain('间隔重复比临时抱佛脚省时间');
    expect(prompt).toContain('试了一周，确实省力');
    expect(prompt).toContain('2026-09-07');
  });

  it('asks for one document, titled by a keyword line', () => {
    const prompt = consolidateEntriesPrompt.build({ entries, instruction: '' });

    // The interface takes the title from that line and the sources from what it
    // sent, so both contracts have to be stated rather than guessed.
    expect(prompt).toContain('#+TITLE: 标题');
    expect(prompt).toContain('``` 代码块');
    expect(prompt).toContain('不要丢事实');
  });

  it('passes the user’s own instruction on, when there is one', () => {
    const prompt = consolidateEntriesPrompt.build({
      entries,
      instruction: '按主题分节，不要按时间',
    });

    expect(prompt).toContain('要求：按主题分节，不要按时间');
  });

  it('says so when there is no instruction of their own', () => {
    const prompt = consolidateEntriesPrompt.build({ entries, instruction: '   ' });

    expect(prompt).toContain('按上面的默认要求整理');
  });

  it('stops at the cap rather than sending a whole journal', () => {
    const many = Array.from({ length: MAX_CONSOLIDATED_ENTRIES + 5 }, (_, index) => ({
      day: '2026-09-07',
      text: `第 ${index} 条`,
    }));

    const prompt = consolidateEntriesPrompt.build({ entries: many, instruction: '' });

    expect(prompt).toContain(`共 ${MAX_CONSOLIDATED_ENTRIES} 条`);
    expect(prompt).not.toContain(`第 ${MAX_CONSOLIDATED_ENTRIES + 4} 条`);
  });
});
