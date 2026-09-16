import { describe, expect, it } from 'vitest';
import { draftNotePrompt } from './draft-note-prompt';

const source = {
  reference: 'orgdown://journal/abc',
  label: '复盘要跟日程表一起做',
  day: '2026-09-07',
  text: '结论只有一个：复盘要跟日程表一起做，否则它总是第一个被推掉的事。',
};

describe('draftNotePrompt', () => {
  it('carries the request and the numbered material', () => {
    const prompt = draftNotePrompt.build({
      instruction: '把这周的复盘写成一篇给团队看的总结',
      sources: [source],
    });

    expect(prompt).toContain('要求：把这周的复盘写成一篇给团队看的总结');
    expect(prompt).toContain('[1] 复盘要跟日程表一起做（2026-09-07）');
    expect(prompt).toContain('复盘要跟日程表一起做，否则它总是第一个被推掉的事。');
  });

  it('asks for a whole document in a fenced block, with no title line', () => {
    const prompt = draftNotePrompt.build({ instruction: 'x', sources: [source] });

    // The app names the file and writes `#+TITLE:` itself (`ADR-0027`), so a
    // title inside the block would be a second one.
    expect(prompt).toContain('``` 代码块');
    expect(prompt).toContain('不含 `#+TITLE:`');
    expect(prompt).toContain('**完整的一篇**');
  });

  it('says the material is the only truth, and to explain what is missing', () => {
    const prompt = draftNotePrompt.build({ instruction: 'x', sources: [source] });

    expect(prompt).toContain('只使用下面的材料');
    expect(prompt).toContain('缺什么就在代码块外说明');
  });

  it('says so when there is nothing to draft from', () => {
    expect(draftNotePrompt.build({ instruction: 'x', sources: [] })).toContain('（没有材料。）');
  });
});
