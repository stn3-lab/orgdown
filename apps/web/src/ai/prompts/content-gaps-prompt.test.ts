import { describe, expect, it } from 'vitest';
import {
  contentGapsPrompt,
  MAX_GAP_CANDIDATES,
  MAX_GAP_PICKS,
  TOPIC_LIMIT,
  type GapCandidateLine,
} from './content-gaps-prompt';

/** One section two siblings share. */
const candidate = (index: number): GapCandidateLine => ({
  id: `小节 ${index}`,
  evidence: [
    { title: `旧文稿 ${index}`, day: '2026-03-04', excerpt: '- 谁来验收' },
    { title: `旧文稿 ${index} 之二`, day: '2026-04-11', excerpt: '- 什么时候回看' },
  ],
});

const SUBJECT = {
  title: '新的方案',
  headings: ['目标', '方法'],
  excerpt: '这次要做的是迁移。',
};

describe('contentGapsPrompt', () => {
  it('shows the note, what it already has, and the evidence for each gap', () => {
    const prompt = contentGapsPrompt.build({ subject: SUBJECT, candidates: [candidate(1)] });

    expect(prompt).toContain('正在写的是：《新的方案》');
    expect(prompt).toContain('它已经有这些小标题：目标、方法');
    expect(prompt).toContain('id: 小节 1（2 篇里有它）');
    expect(prompt).toContain('- 谁来验收');
    expect(prompt).toContain('- 什么时候回看');
  });

  it('asks for a title to write, a reason, and nothing else', () => {
    const prompt = contentGapsPrompt.build({ subject: SUBJECT, candidates: [candidate(1)] });

    expect(prompt).toContain('{"gaps":[{"id":"…","topic":"…","why":"…"}]}');
    expect(prompt).toContain(`最多 ${MAX_GAP_PICKS} 条`);
    expect(prompt).toContain(`不超过 ${TOPIC_LIMIT} 字`);
  });

  it('says where the topic will go, so it is written to be usable', () => {
    // The topic becomes a heading or a task line, so "补充市场分析" would land in
    // somebody's file as a heading that says what to do rather than what it is.
    const prompt = contentGapsPrompt.build({ subject: SUBJECT, candidates: [candidate(1)] });

    expect(prompt).toContain('加一节会用它做标题，记成待办会用它做那条待办');
    expect(prompt).toContain('具体、可做');
  });

  it('says the program only compared structure, and that judging is the agent’s job', () => {
    const prompt = contentGapsPrompt.build({ subject: SUBJECT, candidates: [candidate(1)] });

    expect(prompt).toContain('它不知道这篇**是不是故意不写**');
    expect(prompt).toContain('不要复述"别的几篇里有这一段"');
  });

  it('says that filling nothing is allowed, and sends no more than the cap', () => {
    const many = Array.from({ length: MAX_GAP_CANDIDATES + 3 }, (_, index) => candidate(index));
    const prompt = contentGapsPrompt.build({ subject: SUBJECT, candidates: many });

    expect(prompt).toContain('{"gaps":[]}');
    expect(prompt).toContain(`共 ${MAX_GAP_CANDIDATES} 个`);
    expect(prompt).not.toContain(`id: 小节 ${MAX_GAP_CANDIDATES}`);
  });

  it('says a note with no headings has none, rather than showing an empty list', () => {
    const prompt = contentGapsPrompt.build({
      subject: { ...SUBJECT, headings: [] },
      candidates: [candidate(1)],
    });

    expect(prompt).toContain('它已经有这些小标题：（没有）');
  });

  it('asks for the number the reader set, not for the ceiling', () => {
    const prompt = contentGapsPrompt.build({
      subject: SUBJECT,
      candidates: [candidate(1)],
      limit: 1,
    });

    expect(prompt).toContain('最多 1 条');
    expect(prompt).not.toContain(`最多 ${MAX_GAP_PICKS} 条`);
  });
});
