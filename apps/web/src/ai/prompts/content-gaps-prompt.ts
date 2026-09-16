// [笔记页 / 可能缺的一节] - 从"你别的几篇里有、这篇没有"的小节里，挑出真正该补的，并写成一句能用的题目。
//
// Inputs:
//   - subject: { title: string; headings: string[]; excerpt: string } - 正在写的这篇
//     （标题、它已经有的大纲、开头一段）。
//   - candidates: readonly GapCandidateLine[] - 程序比出来的缺口：同标签的别的记录里有、
//     这篇没有的小节，最多 MAX_GAP_CANDIDATES 条；每条带哪几篇有它（`evidence`：标题、
//     日期、那一节的开头几行）。
// Outputs:
//   - **只有一段 JSON**：`{"gaps":[{"id":"…","topic":"…","why":"…"}]}`。`id` 必须是输入里
//     出现过的那个小节标题；`topic` 是**要写进这篇的题目**（加一节就用它做标题，记成待办就用它做
//     那条待办），一句话、具体、可做；`why` 说清为什么它对现在这篇重要。界面只认它见过的 id，
//     内容本身**由程序**去取（`ADR-0027`/`ADR-0073`），写不写是用户按下的那一下。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import { clampPickLimit } from './pick-limit';
import type { PromptModule } from '../types/promptTypes';

/** One document that has the section this note lacks. */
export interface GapEvidenceLine {
  readonly title: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** What it wrote under that heading. */
  readonly excerpt: string;
}

/** One section the note's siblings share and it does not have. */
export interface GapCandidateLine {
  /** The heading title — the only id an answer may name. */
  readonly id: string;
  readonly evidence: readonly GapEvidenceLine[];
}

/** Input accepted by {@link contentGapsPrompt}. */
export interface ContentGapsPromptInput {
  readonly subject: {
    readonly title: string;
    readonly headings: readonly string[];
    readonly excerpt: string;
  };
  readonly candidates: readonly GapCandidateLine[];
  /** How many the answer may name (`F-IA-005` AC32); the ceiling by default. */
  readonly limit?: number;
}

/** How many candidate sections are sent. */
export const MAX_GAP_CANDIDATES = 8;

/** How many gaps are worth offering. */
export const MAX_GAP_PICKS = 3;

/** Longest excerpt sent for one section. */
const EXCERPT_LIMIT = 200;

/** Longest topic kept, in characters — it becomes a heading or a task. */
export const TOPIC_LIMIT = 40;

const instructionsFor = (limit: number): string =>
  [
  '用户正在写一篇笔记。下面这些小节，**他别的几篇同主题的记录里有，这一篇没有**。',
  '',
  '程序只能比结构——"这个标题在别的两篇里出现过"——它不知道这篇**是不是故意不写**。',
  '有的缺口是真的漏了，有的是这篇不需要。判断哪一个该补，是你要回答的。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"gaps":[{"id":"…","topic":"…","why":"…"}]}`。',
  '2. `id` 只能使用下面出现过的**小节标题**，不得编造；一个都不该补就给 `{"gaps":[]}`。',
  `3. 最多 ${limit} 条，按"最该补"从高到低。`,
  `4. \`topic\` 是**要写进这篇的一句话题目**（不超过 ${TOPIC_LIMIT} 字，具体、可做，`,
  '   例如"竞争对手各自的做法"而不是"补充市场分析"）；加一节会用它做标题，记成待办会用它做那条待办。',
  '5. `why` 一句话说清为什么它对**现在这篇**重要（别的那几篇里它是干什么用的）。',
  '6. 不要复述"别的几篇里有这一段"——那是程序已经说过的话。',
].join('\n');

/**
 * Renders one request for what a note is missing.
 *
 * The candidate is a heading another document has, and the evidence is what that
 * document wrote under it: the whole question is whether the section means
 * something in *this* note, and a title alone cannot say.
 */
export const contentGapsPrompt: PromptModule<ContentGapsPromptInput> = {
  id: 'content-gaps',
  version: '1',

  build: ({ subject, candidates, limit }) => {
    const ask = clampPickLimit(limit, MAX_GAP_PICKS);
    const shown = candidates.slice(0, MAX_GAP_CANDIDATES);
    const blocks = shown.map((candidate) => {
      const evidence = candidate.evidence.map(
        (entry) =>
          `  - ${entry.day} ${entry.title}\n    ${entry.excerpt
            .slice(0, EXCERPT_LIMIT)
            .replace(/\n/g, '\n    ')}`,
      );
      return [`- id: ${candidate.id}（${candidate.evidence.length} 篇里有它）`, ...evidence].join(
        '\n',
      );
    });

    return [
      instructionsFor(ask),
      '',
      `正在写的是：《${subject.title}》`,
      `它已经有这些小标题：${subject.headings.length === 0 ? '（没有）' : subject.headings.join('、')}`,
      subject.excerpt.slice(0, EXCERPT_LIMIT).replace(/\n/g, '\n'),
      '',
      `同主题的其他记录里有、这篇没有的小节（共 ${shown.length} 个）：`,
      blocks.join('\n'),
    ].join('\n');
  },
};
