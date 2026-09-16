import { describe, expect, it } from 'vitest';
import { MAX_THEME_PROPOSALS } from '@/ai/prompts/emerging-themes-prompt';
import { parseThemeProposals } from './theme-proposals';

const KNOWN = ['间隔', '重复', '复盘'];

describe('parseThemeProposals', () => {
  it('keeps the words it was sent, with the name the agent suggested', () => {
    const answer = JSON.stringify({
      themes: [
        { id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' },
        { id: '复盘', name: '每周复盘', why: '周一早上那件事又回来了' },
      ],
    });

    expect(parseThemeProposals(answer, KNOWN)).toEqual([
      { id: '重复', name: '间隔重复', why: '你一直在琢磨复习的节奏' },
      { id: '复盘', name: '每周复盘', why: '周一早上那件事又回来了' },
    ]);
  });

  it('drops a word the program never counted', () => {
    const answer = JSON.stringify({
      themes: [
        { id: '从未出现过', name: '编的', why: '编的' },
        { id: '复盘', name: '每周复盘', why: '真的' },
      ],
    });

    expect(parseThemeProposals(answer, KNOWN)).toEqual([
      { id: '复盘', name: '每周复盘', why: '真的' },
    ]);
  });

  it('normalises the suggested name the way the write will', () => {
    // What a card shows before the button is pressed has to be what lands in
    // the file, so the same function normalises both (`tagNameFrom`).
    const answer = JSON.stringify({
      themes: [{ id: '间隔', name: '#间隔 重复', why: 'R' }],
    });

    expect(parseThemeProposals(answer, KNOWN)).toEqual([
      { id: '间隔', name: '间隔-重复', why: 'R' },
    ]);
  });

  it('drops a proposal whose name is nothing at all', () => {
    const answer = JSON.stringify({ themes: [{ id: '间隔', name: '#', why: 'R' }] });

    expect(parseThemeProposals(answer, KNOWN)).toEqual([]);
  });

  it('proposes nothing out of prose, or out of the wrong shape', () => {
    expect(parseThemeProposals('最近没什么新主题。', KNOWN)).toEqual([]);
    expect(parseThemeProposals('{"themes":[]}', KNOWN)).toEqual([]);
    expect(parseThemeProposals('{"themes":[{"id":"间隔"}]}', KNOWN)).toEqual([]);
    expect(parseThemeProposals('', KNOWN)).toEqual([]);
  });

  it('keeps one of each word, and no more than the cap', () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      id: `词${index}`,
      name: `名${index}`,
      why: `R${index}`,
    }));
    const answer = JSON.stringify({
      themes: [{ id: '间隔', name: '一', why: '第一次' }, { id: '间隔', name: '二', why: '又' }, ...many],
    });

    const kept = parseThemeProposals(answer, [...KNOWN, ...many.map((one) => one.id)]);

    expect(kept[0]).toEqual({ id: '间隔', name: '一', why: '第一次' });
    expect(kept).toHaveLength(MAX_THEME_PROPOSALS);
  });

  it('keeps as many as the reader asked for, and no more', () => {
    const answer = JSON.stringify({
      themes: [
        { id: '间隔', name: '一', why: '第一次' },
        { id: '复习', name: '二', why: '第二次' },
      ],
    });

    expect(parseThemeProposals(answer, [...KNOWN, '复习'], 1)).toEqual([
      { id: '间隔', name: '一', why: '第一次' },
    ]);
  });
});
