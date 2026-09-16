// [时间线条目 / AI 助手] - 为一条捕捉到的内容建议标签。
//
// Inputs:
//   - content: string - 条目文本。
//   - vocabulary: readonly string[] - 用户已有的标签，让建议复用而不是另造同义词。
// Outputs:
//   - 一个 JSON 字符串数组，例如 ["工作","阅读"]；不需要建议时输出 []。
//     结果由调用方解析并作为**建议**呈现，用户点选后才写入条目。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** Input accepted by {@link suggestTagsPrompt}. */
export interface SuggestTagsInput {
  /** The entry's text. */
  readonly content: string;
  /** Tags the user already uses, so suggestions join the vocabulary, not fork it. */
  readonly vocabulary: readonly string[];
}

/*
 * The vocabulary is passed in deliberately. Without it an agent invents a new
 * synonym for every capture — "工作" one day, "职场" the next — and a tag system
 * that fragments is worse than no tags at all.
 */
const buildVocabularySection = (vocabulary: readonly string[]): string =>
  vocabulary.length === 0
    ? '用户目前没有任何标签，你可以自由提议。'
    : `用户已有的标签：${vocabulary.join('、')}\n请优先复用它们。`;

/**
 * Suggests tags for one entry.
 *
 * Used by the journal's block action, where the answer is offered as chips the
 * user accepts individually — so the prompt asks for tags and nothing else.
 */
export const suggestTagsPrompt: PromptModule<SuggestTagsInput> = {
  id: 'suggest-tags',
  version: '1',

  build: ({ content, vocabulary }) =>
    [
      '你是一名整理笔记的助手。请为下面这条条目建议 1 到 4 个标签。',
      '',
      '要求：',
      '1. 只输出一个 JSON 字符串数组，例如 ["工作","阅读"]。不要解释，不要代码围栏。',
      '2. 标签要短，不带 # 号。',
      '3. 如果这条内容不值得打标签，输出 []。',
      '',
      buildVocabularySection(vocabulary),
      '',
      '条目内容：',
      content,
    ].join('\n'),
};
