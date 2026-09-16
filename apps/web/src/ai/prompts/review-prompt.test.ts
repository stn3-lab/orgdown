import { describe, expect, it } from 'vitest';
import {
  MAX_REVIEW_ENTRIES,
  MAX_REVIEW_ENTRY_CHARACTERS,
  MAX_REVIEW_NEIGHBOURS,
  reviewPrompt,
  type ReviewEntry,
} from './review-prompt';

/** A journal entry. */
const entry = (day: string, text = '发生了一件事'): ReviewEntry => ({ day, text });

describe('neighbours', () => {
  it('offers them as a separate section, numbered after the period', () => {
    const prompt = reviewPrompt.build({
      period: '本周',
      entries: [entry('2026-09-14', '和产品确认了排期')],
      neighbours: [{ day: '', text: '间隔重复比死记硬背省时间' }],
    });

    // The numbering is one list: a citation in the answer and a row in the
    // source list have to mean the same document.
    expect(prompt).toContain('[1] 9月14日');
    expect(prompt).toContain('相邻的记录（不在这个时间范围里）');
    expect(prompt).toContain('[2] （没有日期）');
    expect(prompt).toContain('间隔重复比死记硬背省时间');
  });

  it('says what a neighbour is, so it is not written up as this week', () => {
    const prompt = reviewPrompt.build({
      period: '本周',
      entries: [entry('2026-09-14')],
      neighbours: [{ day: '', text: '很久以前的想法' }],
    });

    expect(prompt).toContain('它们**不在**这个时间范围里');
    expect(prompt).toContain('不要把相邻当成这段时间发生的事');
  });

  it('offers only a handful, and none when there are none', () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      day: '',
      text: `想法 ${index}`,
    }));

    const prompt = reviewPrompt.build({ period: '本周', entries: [entry('2026-09-14')], neighbours: many });
    expect(prompt).toContain(`[${1 + MAX_REVIEW_NEIGHBOURS}]`);
    expect(prompt).not.toContain(`想法 ${MAX_REVIEW_NEIGHBOURS}`);

    // Without any, the section is not there to be read as an empty promise —
    // the instructions still describe what a neighbour would be.
    expect(reviewPrompt.build({ period: '本周', entries: [entry('2026-09-14')] })).not.toContain(
      '相邻的记录（不在这个时间范围里）',
    );
  });
});

describe('reviewPrompt', () => {
  it('names the range and numbers the entries', () => {
    const prompt = reviewPrompt.build({
      period: '本周',
      entries: [entry('2026-09-14', '和产品确认了排期'), entry('2026-09-15', '写了周报')],
    });

    expect(prompt).toContain('时间范围：本周');
    expect(prompt).toContain('[1] 9月14日');
    expect(prompt).toContain('和产品确认了排期');
    expect(prompt).toContain('[2] 9月15日');
  });

  it('asks for the three sections a review is made of', () => {
    const prompt = reviewPrompt.build({ period: '今天', entries: [entry('2026-09-14')] });

    expect(prompt).toContain('「做了什么」「还没做完」「值得接上的线头」');
    // And says what to do when a section has nothing to say.
    expect(prompt).toContain('「（无）」');
  });

  it('says so when the period is empty', () => {
    const prompt = reviewPrompt.build({ period: '今天', entries: [] });

    expect(prompt).toContain('（这段时间没有条目。）');
  });

  it('keeps the end of a long period and admits it', () => {
    const many = Array.from({ length: MAX_REVIEW_ENTRIES + 5 }, (_, index) =>
      entry(`2026-09-${String(index + 1).padStart(2, '0')}`, `第 ${index} 条`),
    );

    const prompt = reviewPrompt.build({ period: '本周', entries: many });

    // The newest entries are kept: a period that overflows is about where it
    // ended, and the prompt says the material is partial.
    expect(prompt).toContain('第 34 条');
    expect(prompt).not.toContain('第 0 条');
    expect(prompt).toContain('（条目较多，这里是最新的一部分。）');
  });

  it('cuts an entry that is longer than a review needs', () => {
    const prompt = reviewPrompt.build({
      period: '今天',
      entries: [entry('2026-09-14', '字'.repeat(MAX_REVIEW_ENTRY_CHARACTERS + 20))],
    });

    expect(prompt).toContain('（已截断）');
  });
});
