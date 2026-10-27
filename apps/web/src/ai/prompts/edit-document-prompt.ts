// [文稿 / Agent 模式批量修改] - 按一条指令改整篇文档，并给出可逐条采纳的完整版本。
//
// Inputs:
//   - document: string - 文稿正文的当前文本。
//   - instruction: string - 用户对整篇文档的要求，例如"把所有三级标题提升为二级标题"。
//   - title: string - 文稿标题，帮助 agent 理解这篇在讲什么。
// Outputs:
//   - 一段回答，其中包含一个 ``` 代码块，块内是**修改后的完整文档**。
//     界面逐段比较原文与这个版本，让用户决定采纳哪几段；块外的文字作为说明展示。
//     没有代码块（agent 只解释了做法）时，界面不会提供"应用"。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** Input accepted by {@link editDocumentPrompt}. */
export interface EditDocumentInput {
  /** Title of the note, so the instruction can say "this document". */
  readonly title: string;
  /** The note's body as it stands. */
  readonly document: string;
  /** What the user asked for, in their own words. */
  readonly instruction: string;
}

const INSTRUCTIONS = [
  '你是用户文稿的编辑。用户会给出一条对**整篇文档**的要求，你要返回修改后的完整文档。',
  '',
  '要求：',
  '1. 只做用户要求的那件事。没被要求的地方**逐字保留**，包括空行、拼写和缩进。',
  '2. 返回**完整**文档，而不是差异、片段或摘要，放在一个 ``` 代码块里。',
  '3. 代码块内只有文档本身；说明放在代码块之外，一两句就够。',
  '4. 保留 Org Mode 结构与标记：标题星号、列表符号、复选框、标签、链接、属性抽屉。',
  '5. 不要添加原文没有的事实，不要把句子改写成自己的风格。',
  '6. 保持原语言：文档是中文就用中文。',
  '7. 如果这条要求做不到或意思不清，就在代码块外说明并提问，不要猜着改。',
].join('\n');

/**
 * Renders one Agent-mode instruction for a whole document.
 *
 * There is no transcript: this is a command rather than a conversation, and the
 * user reviews the result rather than arguing with it in the same panel. A
 * follow-up is another instruction, and the next proposal is compared against
 * whatever the document then says.
 */
export const editDocumentPrompt: PromptModule<EditDocumentInput> = {
  id: 'edit-document',
  version: '1',

  build: ({ title, document, instruction }) =>
    [
      INSTRUCTIONS,
      '',
      `标题：${title}`,
      '',
      '当前文档：',
      document,
      '',
      `要求：${instruction}`,
    ].join('\n'),
};
