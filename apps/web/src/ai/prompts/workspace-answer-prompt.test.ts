import { describe, expect, it } from 'vitest';
import {
  MAX_ANSWER_SOURCES,
  MAX_SOURCE_CHARACTERS,
  workspaceAnswerPrompt,
  type WorkspaceAnswerSource,
} from './workspace-answer-prompt';

/** A source document. */
const source = (label: string, text = '正文'): WorkspaceAnswerSource => ({
  label,
  day: '',
  text,
});

describe('workspaceAnswerPrompt', () => {
  it('numbers the material so an answer can cite it', () => {
    const prompt = workspaceAnswerPrompt.build({
      question: '排期是什么时候定的？',
      sources: [source('周报', '周一和产品确认了排期'), source('会议记录')],
    });

    expect(prompt).toContain('问题：排期是什么时候定的？');
    expect(prompt).toContain('[1] 周报');
    expect(prompt).toContain('[2] 会议记录');
    expect(prompt).toContain('周一和产品确认了排期');
  });

  it('carries the day of an entry so the answer can place it in time', () => {
    const prompt = workspaceAnswerPrompt.build({
      question: 'x',
      sources: [{ label: '周报', day: '2026-09-14', text: 'y' }],
    });

    expect(prompt).toContain('[1] 周报（2026-09-14）');
  });

  it('says so when the search found nothing', () => {
    // The agent must not answer from memory when there is no material.
    const prompt = workspaceAnswerPrompt.build({ question: 'x', sources: [] });

    expect(prompt).toContain('（没有检索到材料。）');
  });

  it('stops at the number of sources it promised', () => {
    const many = Array.from({ length: MAX_ANSWER_SOURCES + 5 }, (_, index) =>
      source(`第 ${index} 篇`),
    );

    const prompt = workspaceAnswerPrompt.build({ question: 'x', sources: many });

    expect(prompt).toContain(`[${MAX_ANSWER_SOURCES}] 第 ${MAX_ANSWER_SOURCES - 1} 篇`);
    expect(prompt).not.toContain(`[${MAX_ANSWER_SOURCES + 1}]`);
  });

  it('cuts a document that is longer than the prompt should carry', () => {
    const prompt = workspaceAnswerPrompt.build({
      question: 'x',
      sources: [source('长文', '字'.repeat(MAX_SOURCE_CHARACTERS + 50))],
    });

    expect(prompt).toContain('（已截断）');
    expect(prompt.length).toBeLessThan(MAX_SOURCE_CHARACTERS + 500);
  });
});
  it('carries the exchange so far when the question is a follow-up', () => {
    const prompt = workspaceAnswerPrompt.build({
      question: '那第二点呢？',
      sources: [source('Reading notes', 'interval repetition works')],
      history: [{ question: '这周读了什么？', answer: '读了一篇关于间隔重复的文章 [1]。' }],
    });

    /*
     * "那第二点呢" carries no material of its own: the conversation is about what
     * the first question retrieved, so the earlier turns travel with the ask.
     */
    expect(prompt).toContain('此前的对话：');
    expect(prompt).toContain('用户：这周读了什么？');
    expect(prompt).toContain('你：读了一篇关于间隔重复的文章 [1]。');
    // And the history comes before the new question, in the order it happened.
    expect(prompt.indexOf('此前的对话：')).toBeLessThan(prompt.indexOf('问题：那第二点呢？'));
  });

  it('says nothing about a conversation when there is none', () => {
    const prompt = workspaceAnswerPrompt.build({
      question: '这周读了什么？',
      sources: [source('Reading notes', 'interval repetition works')],
    });

    expect(prompt).not.toContain('此前的对话：');
  });
