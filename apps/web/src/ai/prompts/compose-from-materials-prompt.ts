// [工作台 / 把物料编排成产出物] - 用画布上的物料写出产出物的正文，并逐条注明用了哪份物料。
//
// Inputs:
//   - title: string - 产出物（那篇笔记）的标题。
//   - document: string - 产出物当前正文，可能为空（新笔记就是从这里开始写的）。
//   - instruction: string - 用户自己的要求，例如"写成一篇 1500 字的调研报告"。
//   - materials: readonly ComposeMaterialInput[] - 画布上的物料：引用、标签、正文（调用方可能截断）。
// Outputs:
//   - 一段回答，其中包含一个 ``` 代码块，块内是**产出物的完整正文**。
//     界面逐段比较原文与这个版本，让用户决定采纳哪几段；块外的文字作为说明展示。
//   - 正文里用到某条物料时必须原样写出它的引用（`[[orgdown://…][标签]]`），没用到就不要写 ——
//     引用是产出物与物料之间唯一的连接，编出来的引用会让画布说谎。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One material, as the prompt carries it. */
export interface ComposeMaterialInput {
  /** The reference the deliverable must cite it with, exactly as written. */
  readonly reference: string;
  /** What the material is called, for the agent's own reading. */
  readonly label: string;
  /**
   * Its text, as much as the caller could afford to send.
   *
   * The card on the canvas shows one line, but a composition has to be written
   * *from* the material — a real run answered "只给了标题和开头的小标题，正文没有出现"
   * and could only write a TODO — so the caller hands over the body, bounded.
   */
  readonly text: string;
}

/** Input accepted by {@link composeFromMaterialsPrompt}. */
export interface ComposeFromMaterialsInput {
  readonly title: string;
  readonly document: string;
  readonly instruction: string;
  readonly materials: readonly ComposeMaterialInput[];
}

const INSTRUCTIONS = [
  '你在用户的工作台上。台面上有一份**产出物**（它本身是一篇笔记）和若干**物料**（笔记与日记条目）。',
  '用户的目的是把物料里吸收到的东西，编排成这份产出物。请写出产出物的完整正文。',
  '',
  '要求：',
  '1. 返回**完整正文**（不是差异、片段或摘要），放在一个 ``` 代码块里；说明放在代码块外，一两句就够。',
  '2. **用到某条物料时，在句子后面原样写上它的引用**：`[[orgdown://note/xxx][标签]]` 或',
  '   `[[orgdown://journal/xxx][标签]]`，标签用你写的那句话能读通的说法。',
  '3. **没用到就不要出现它的引用**：引用是产出物和物料之间唯一的连接，编出来的引用会让工作台说谎。',
  '4. 素材里没有的事实不要写成断言。确实需要但素材没说的，写成 `TODO 核实：…`，不要编。',
  '4b. 物料正文可能被截断（会写明）；截断处没有的东西就当作没有，别补。',
  '5. 保留 Org Mode 结构：标题用星号、列表用 `-`、必要处用引用块与代码块；正文要让 Emacs 也能读。',
  '6. 产出物已有的正文里，用户没要求改的部分**逐字保留**（含空行、拼写与缩进）。',
  '7. 保持用户的语言：中文就写中文。',
  '8. 如果用户的要求做不到、或物料明显不够，就在代码块外说清楚缺什么。',
].join('\n');

/**
 * Composes a deliverable out of a workbench's materials (`F-OE-013`).
 *
 * The answer is a document body, and it is handed to the same review the note
 * page's Agent mode uses: ask, compare, take the parts worth taking
 * (`ADR-0130`). The one thing this prompt adds to that flow is requirement 2 —
 * **the citations are the point** — because the workbench's canvas is drawn from
 * them: an invented reference would put a card on a canvas with no material
 * behind it.
 */
export const composeFromMaterialsPrompt: PromptModule<ComposeFromMaterialsInput> = {
  id: 'compose-from-materials',
  version: '1',
  build: ({ title, document, instruction, materials }) =>
    [
      INSTRUCTIONS,
      '',
      `产出物标题：${title === '' ? '（还没有标题）' : title}`,
      '',
      '产出物当前正文：',
      document.trim() === '' ? '（还是空的）' : document,
      '',
      '台面上的物料：',
      ...(materials.length === 0
        ? ['（还没有物料）']
        : materials.map(
            (material, index) =>
              `${String(index + 1)}. ${material.label}\n   引用：${material.reference}\n   正文：\n${material.text}`,
          )),
      '',
      `用户的要求：${instruction.trim() === '' ? '（没有特别要求，把物料编排成一篇能读的东西）' : instruction}`,
      '',
      '请写出产出物的完整正文（代码块里只有正文）。',
    ].join('\n'),
};
