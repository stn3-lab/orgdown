// [对话 / 从材料起草产出物] - 用用户给的材料起草一篇面向读者的产出物（文稿）。
//
// Inputs:
//   - instruction: string - 用户想要什么，例如"把这周的复盘写成一篇给团队看的总结"。
//   - sources: readonly WorkspaceAnswerSource[] - 允许使用的材料，编号从 1 开始。
// Outputs:
//   - 一段回答，其中包含一个 ``` 代码块，块内是**完整的正文**（Org 文本，不要 `#+TITLE:`，
//     标题由界面按用户的要求单独拟定）；块外一两句说明：用了哪几条材料、还缺什么。
//     材料不足以成文时不要编造，直接在块外说明——界面在没有代码块时不会写任何文件。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';
import {
  MAX_ANSWER_SOURCES,
  MAX_SOURCE_CHARACTERS,
  type WorkspaceAnswerSource,
} from './workspace-answer-prompt';

/** Input accepted by {@link draftNotePrompt}. */
export interface DraftNoteInput {
  /** What the user asked for, in their own words. */
  readonly instruction: string;
  /** The material that may be used, in the order the interface lists it. */
  readonly sources: readonly WorkspaceAnswerSource[];
}

const INSTRUCTIONS = [
  '你要用用户自己的材料，替他起草一篇**面向读者的产出物**（一篇文稿）。',
  '',
  '要求：',
  '1. 只使用下面的材料。材料里没有的事实不要写；缺什么就在代码块外说明。',
  '2. 正文放在一个 ``` 代码块里，是**完整的一篇**，不是提纲、不是片段、不含 `#+TITLE:`。',
  '3. 用 Org Mode 写正文：需要时用 `*` 标题分层，列表用 `-`。',
  '4. 语言与材料一致（中文材料写中文），语气清楚、直接，别写成官样文章。',
  '5. 代码块外写一两句：这份草稿用了哪几条材料、哪一部分你觉得还需要用户补。',
  '6. 不要替用户下结论：材料没有说的事，不要写得像他说过。',
].join('\n');

/**
 * Cuts a document to the part that fits the prompt.
 * @param text - Document text.
 * @returns The text, with a marker when it was cut.
 */
const shorten = (text: string): string =>
  text.length <= MAX_SOURCE_CHARACTERS
    ? text
    : `${text.slice(0, MAX_SOURCE_CHARACTERS)}…（已截断）`;

/**
 * Drafts an output from the user's own material (`F-IA-009` US-IA-009.4).
 *
 * The counterpart of {@link editDocumentPrompt}: that one rewrites a document
 * the user already has, this one starts a new one from what the workspace holds.
 * Same contract for the answer — a fenced complete document, prose outside it —
 * because the interface reads both with the same parser, and because a draft
 * that arrives as a chat message would be a draft nobody can keep.
 */
export const draftNotePrompt: PromptModule<DraftNoteInput> = {
  id: 'draft-note',
  version: '1',

  build: ({ instruction, sources }) => {
    const material = sources.slice(0, MAX_ANSWER_SOURCES);
    const rendered =
      material.length === 0
        ? '（没有材料。）'
        : material
            .map((source, index) => {
              const day = source.day === '' ? '' : `（${source.day}）`;
              return `[${index + 1}] ${source.label}${day}\n${shorten(source.text)}`;
            })
            .join('\n\n');

    return [
      INSTRUCTIONS,
      '',
      `要求：${instruction}`,
      '',
      '材料：',
      rendered,
    ].join('\n');
  },
};
