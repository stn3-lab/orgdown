// [搜索 / 按意思找] - 关键词一个都没命中时，让本地 agent 从工作区索引里挑出意思相近的记录。
//
// Inputs:
//   - query: string - 用户输入的查询。
//   - candidates: readonly { n: number; title: string; snippet: string }[] - 工作区索引里的文档，
//     n 从 1 开始编号，界面用它把结果对回去。
// Outputs:
//   - 一个有序列表，每行 `n. 一句话理由`：n 是最贴合的候选编号。**没有提到的一律不显示**——
//     这里给的是一份索引而不是命中，把未提及的也列出来等于把所有文档都列出来。
//     真的没有相近的，只回答一行：没有。

import type { PromptModule } from '../types/promptTypes';
import type { RankCandidate } from './rank-results-prompt';

/** Input accepted by {@link searchByMeaningPrompt}. */
export interface SearchByMeaningInput {
  /** What the user searched for. */
  readonly query: string;
  /** The workspace index, numbered by the caller. */
  readonly candidates: readonly RankCandidate[];
}

const INSTRUCTIONS = [
  '用户在翻自己以前的文稿，想找"讲的是同一件事"的记录，但一个词都没匹配上。',
  '下面是他搜的东西，以及他工作区的索引（每条前面是编号，后面是它开头的一小段）。',
  '',
  '要求：',
  '1. 只按"意思上是否贴近"判断，不要按字面、时间或长度。同义词、换一种说法、举例、反面讨论都算贴近。',
  '2. 输出一个有序列表，每行写成：编号. 一句话理由（理由不超过 30 字，说清它们为什么是同一件事）。',
  '3. 相关的排在前面，最多 5 条。拿不准的不要列——宁可只给一条真的。',
  '4. 没有一条真的贴近，就只回答一行：没有。',
  '5. 除了这个列表，不要写别的内容：没有前言、没有总结、不要代码块。',
].join('\n');

/**
 * Renders one "find it by meaning" request.
 *
 * The answer is the same shape the relevance ranking asks for, and
 * `parseRanking` reads both: one question ("which of these is about it"), asked
 * of two different lists (`F-IA-003`).
 */
export const searchByMeaningPrompt: PromptModule<SearchByMeaningInput> = {
  id: 'search-by-meaning',
  version: '1',

  build: ({ query, candidates }) => {
    const shown = candidates.map((candidate) => {
      const snippet = candidate.snippet.trim();
      return [`${candidate.n}. ${candidate.title}`, snippet === '' ? '' : `   ${snippet}`]
        .filter((line) => line !== '')
        .join('\n');
    });

    return [
      INSTRUCTIONS,
      '',
      `搜索：${query}`,
      '',
      '工作区索引：',
      shown.join('\n\n'),
    ].join('\n');
  },
};
