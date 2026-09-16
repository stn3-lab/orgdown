import { describe, expect, it } from 'vitest';
import {
  emergingThemesPrompt,
  MAX_THEME_CANDIDATES,
  MAX_THEME_PROPOSALS,
  type ThemeCandidateLine,
} from './emerging-themes-prompt';

/** One counted word, with the documents that carry it. */
const candidate = (index: number): ThemeCandidateLine => ({
  id: `词${index}`,
  count: 4,
  latest: '2026-09-14',
  members: [
    { id: `journal:e${index}`, title: `第 ${index} 条`, day: '2026-09-14', excerpt: '一段记录' },
  ],
});

describe('emergingThemesPrompt', () => {
  it('shows the word, how often it came back, and the evidence', () => {
    const prompt = emergingThemesPrompt.build({
      today: '2026-09-15',
      themes: [candidate(1)],
    });

    expect(prompt).toContain('今天是 2026-09-15');
    expect(prompt).toContain('id: 词1（出现在 4 篇里，最近一次 2026-09-14）');
    expect(prompt).toContain('第 1 条');
    expect(prompt).toContain('一段记录');
  });

  it('asks for a word, a name and a reason, and nothing else', () => {
    const prompt = emergingThemesPrompt.build({ today: '2026-09-15', themes: [candidate(1)] });

    expect(prompt).toContain('{"themes":[{"id":"…","name":"…","why":"…"}]}');
    expect(prompt).toContain('不得编造');
    expect(prompt).toContain(`最多 ${MAX_THEME_PROPOSALS} 条`);
  });

  it('says the name becomes a tag, and what a tag may look like', () => {
    // The most expensive mistake this prompt can invite is a name that cannot
    // be written, so the constraint is stated as the consequence it has.
    const prompt = emergingThemesPrompt.build({ today: '2026-09-15', themes: [candidate(1)] });

    expect(prompt).toContain('会**直接变成写进文件的标签**');
    expect(prompt).toContain('不要空格');
    expect(prompt).toContain('用用户自己已经在用的词');
  });

  it('says counting is not understanding', () => {
    const prompt = emergingThemesPrompt.build({ today: '2026-09-15', themes: [candidate(1)] });

    expect(prompt).toContain('数数只能说明');
    expect(prompt).toContain('不要复述词频');
  });

  it('says that naming nothing is allowed, and sends no more than the cap', () => {
    const many = Array.from({ length: MAX_THEME_CANDIDATES + 4 }, (_, index) => candidate(index));
    const prompt = emergingThemesPrompt.build({ today: '2026-09-15', themes: many });

    expect(prompt).toContain('{"themes":[]}');
    expect(prompt).toContain(`共 ${MAX_THEME_CANDIDATES} 个`);
    expect(prompt).not.toContain(`id: 词${MAX_THEME_CANDIDATES + 1}`);
  });

  it('asks for the number the reader set, not for the ceiling', () => {
    const prompt = emergingThemesPrompt.build({
      today: '2026-09-15',
      themes: [candidate(1)],
      limit: 1,
    });

    expect(prompt).toContain('最多 1 条');
    expect(prompt).not.toContain(`最多 ${MAX_THEME_PROPOSALS} 条`);
  });
});
