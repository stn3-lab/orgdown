// [时间线 / 把几条记录整理成一篇笔记] - 把用户选中的若干条记录合成一篇文档。
//
// Inputs:
//   - entries: readonly { day: string; text: string }[] - 选中的记录，按时间从前到后。
//   - instruction: string - 用户额外的要求，没有时为空串。
// Outputs:
//   - 一段回答，其中包含一个 ``` 代码块，块内是**整篇文档**：第一行是 `#+TITLE: 标题`，
//     其余是正文。界面从这一行取名、把其余作为笔记正文，并**由程序**在末尾附上来源链接。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One selected entry, as the prompt shows it. */
export interface ConsolidateEntry {
  /** Local day the entry was written, `YYYY-MM-DD`, or `''` when it has none. */
  readonly day: string;
  /** The entry's own text. */
  readonly text: string;
}

/** Input accepted by {@link consolidateEntriesPrompt}. */
export interface ConsolidateInput {
  /** Selected entries, oldest first. */
  readonly entries: readonly ConsolidateEntry[];
  /** What the user asked for on top of the default, or `''`. */
  readonly instruction: string;
}

/**
 * How many entries are sent.
 *
 * A prompt is not a place to dump a whole journal: past this the user is asking
 * the agent to read their life, and the answer would be a summary of it. The
 * page says how many were left out, so the number is never a surprise.
 */
export const MAX_CONSOLIDATED_ENTRIES = 30;

const INSTRUCTIONS = [
  '用户沿时间线记下了一些条目，想把选中的这几条整理成**一篇笔记**。这些记录按时间排列，彼此相关。',
  '',
  '要求：',
  '1. 合成一篇连贯的文档：同一件事的说法合起来，重复的结论只留一次。',
  '2. **不要丢事实**：每一条记录里的具体信息（数字、日期、名字、结论）都要在文档里有位置。',
  '3. 不要添加记录里没有的内容，也不要替用户下结论；不确定的地方保留原话。',
  '4. 用 Org Mode：`*` 一级标题分节，列表用 `-`，复选框保留 `- [ ]` / `- [X]` 原样。',
  '5. 保留原有的标签（`#标签`）与链接。',
  '6. 整个文档放在一个 ``` 代码块里，第一行必须是 `#+TITLE: 标题`；标题是这一篇的主题，不要写成日期。',
  '7. 代码块之外只写一两句说明（例如你把哪几条合在了一起、哪里不确定）。',
].join('\n');

/**
 * Renders one consolidation request.
 *
 * The sources are not asked for: the interface writes them from the entries it
 * actually sent, so a note cannot cite something it never saw.
 */
export const consolidateEntriesPrompt: PromptModule<ConsolidateInput> = {
  id: 'consolidate-entries',
  version: '1',

  build: ({ entries, instruction }) => {
    const shown = entries.slice(0, MAX_CONSOLIDATED_ENTRIES);
    const records = shown.map((entry, index) =>
      entry.day === ''
        ? `【${index + 1}】\n${entry.text}`
        : `【${index + 1}·${entry.day}】\n${entry.text}`,
    );

    return [
      INSTRUCTIONS,
      '',
      `选中的记录（共 ${shown.length} 条）：`,
      records.join('\n\n'),
      '',
      instruction.trim() === '' ? '要求：按上面的默认要求整理。' : `要求：${instruction.trim()}`,
    ].join('\n');
  },
};
