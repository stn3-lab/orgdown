// [时间线条目 / AI 助手] - 把一条捕捉到的内容改写得更清晰易读。
//
// Inputs:
//   - content: string - 条目的当前文本，包含用户写下的 Org Mode 标记。
// Outputs:
//   - 一段字符串，只含改写后的条目本身：没有解释、没有额外标题、没有代码围栏。
//     改写结果会被直接写回条目，所以任何多余文字都会变成用户数据。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** Input accepted by {@link polishEntryPrompt}. */
export interface PolishEntryInput {
  /** The entry's current text. */
  readonly content: string;
}

/*
 * The instructions are written in the language the entries are written in, so
 * the instruction and the material are not in tension. The constraints matter
 * more than the request: the answer is written straight back into the entry, so
 * a chatty reply would become the user's note.
 */
const INSTRUCTIONS = [
  '你是一名细心的编辑。请把下面这条记录改写得清晰、准确、易读。',
  '',
  '要求：',
  '1. 只输出改写后的条目本身，不要任何解释、开场白、标题或代码围栏。',
  '2. 保持原意，不要添加原文没有的事实。',
  '3. 保留原有的 Org Mode 标记：标题星号、列表符号、复选框、标签、链接。',
  '4. 保持原文的语言。',
  '5. 如果原文已经足够清楚，就做最小改动。',
].join('\n');

/**
 * Rewrites one entry.
 *
 * Used by the journal's block action, where the result replaces the entry's own
 * text — which is why the prompt spends most of its words on what *not* to emit.
 */
export const polishEntryPrompt: PromptModule<PolishEntryInput> = {
  id: 'polish-entry',
  version: '1',

  build: ({ content }) => `${INSTRUCTIONS}\n\n条目内容：\n${content}`,
};
