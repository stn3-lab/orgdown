// [搜索 / 按相关度重排命中] - 让本地 agent 在子串命中里挑出真正相关的，并说明理由。
//
// Inputs:
//   - query: string - 用户输入的查询（可能带 tag: / todo: 之类的过滤器）。
//   - candidates: readonly { n: number; title: string; snippet: string }[] - 命中的文档，
//     n 从 1 开始编号，界面用它把结果对回去。
// Outputs:
//   - 一个有序列表，每行 `n. 一句话理由`：n 是要排在前面的候选编号，理由说明为什么它和
//     查询有关。不需要列全：没提到的候选由界面按原来的顺序接在后面，所以"不列"等于"不突出"，
//     而不是"丢掉"。与查询无关的候选不要列出来。

import type { PromptModule } from '../types/promptTypes';

/** One document the substring scan found. */
export interface RankCandidate {
  /** One-based number the interface uses to read the answer back. */
  readonly n: number;
  /** Note title, or the first line of a journal entry. */
  readonly title: string;
  /** The line that matched, or the note's own snippet. */
  readonly snippet: string;
}

/** Input accepted by {@link rankResultsPrompt}. */
export interface RankResultsInput {
  /** What the user searched for. */
  readonly query: string;
  /** What the scan found, in the order it found them. */
  readonly candidates: readonly RankCandidate[];
}

const INSTRUCTIONS = [
  '用户在翻自己以前的笔记，想知道哪几条最贴近他问的东西。',
  '下面是他搜的词，以及包含这个词的若干条记录（每条前面是编号）。',
  '',
  '要求：',
  '1. 只按"和这个查询的相关程度"排序，不要按时间、长度或编号。',
  '2. 输出一个有序列表，每行写成：编号. 一句话理由（理由不超过 30 字，说清为什么它相关）。',
  '3. 把最相关的排在前面。不确定或只是顺带提到这个词的，不要列。',
  '4. 有些候选**并不包含**上面的词：它们是通过标签或链接被带进来的。如果它们确实在讲同一件事，',
  '   也请列出来——这正是要找的东西。',
  '5. 除了这个列表，不要写别的内容：没有前言、没有总结、不要代码块。',
  '6. 如果这些候选里没有真正相关的，只回答一行：没有。',
].join('\n');

/**
 * Renders one ranking request.
 *
 * The candidates are numbered by the interface and read back by number, because
 * a local agent cannot know our identifiers and a model that invents one would
 * produce a link that goes nowhere.
 */
export const rankResultsPrompt: PromptModule<RankResultsInput> = {
  id: 'rank-results',
  version: '1',

  build: ({ query, candidates }) => {
    const shown = candidates.map((candidate) => {
      const snippet = candidate.snippet.trim();
      return [
        `${candidate.n}. ${candidate.title}`,
        snippet === '' ? '' : `   ${snippet}`,
      ]
        .filter((line) => line !== '')
        .join('\n');
    });

    return [
      INSTRUCTIONS,
      '',
      `搜索：${query}`,
      '',
      '命中的记录：',
      shown.join('\n\n'),
    ].join('\n');
  },
};
