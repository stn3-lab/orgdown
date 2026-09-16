// [回顾页 / 让它提一提] - 让 agent 在"还没用过"的记录里指出哪几条像同一件事。
//
// Inputs:
//   - records: readonly { id: string; day: string; text: string }[] - 尚未用过的记录，
//     按时间从新到旧，最多 MAX_PROPOSED_RECORDS 条。
// Outputs:
//   - **只有一段 JSON**：`{"groups":[{"ids":["…"],"title":"…","reason":"…"}]}`。
//     `ids` 必须是输入里出现过的 id；每组至少两条；没有值得合并的组时是空数组。
//     界面只用这份 JSON—标题与理由照抄，**笔记由程序另写**（来源引用由程序生成，
//     见 ADR-0027），所以这段回答永远不直接落盘。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One record the agent may group, as the prompt shows it. */
export interface ProposableRecord {
  /** Entry identifier, which is what the answer may name. */
  readonly id: string;
  /** Local day it was written, `YYYY-MM-DD`, or `''` when it has none. */
  readonly day: string;
  /** The record's own text. */
  readonly text: string;
}

/** Input accepted by {@link proposeGroupsPrompt}. */
export interface ProposeGroupsInput {
  /** Records nothing has come of yet, newest first. */
  readonly records: readonly ProposableRecord[];
}

/**
 * How many records are sent.
 *
 * The review can hold years of unsorted thoughts, and a prompt is not a place to
 * send somebody's whole journal: past this the answer would be a summary of a
 * life rather than a suggestion about a week. The page sends the newest, and
 * says how many it left out.
 */
export const MAX_PROPOSED_RECORDS = 40;

const INSTRUCTIONS = [
  '用户在时间线里记下了一些碎片，其中一些**还没有任何去处**（没有文档引用它们，里面也没有待办）。',
  '请找出其中**可以合成一篇笔记**的小组——同一件事的不同侧面、同一个想法的几次记录、一条线索的两端。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"groups":[{"ids":["…"],"title":"…","reason":"…"}]}`。',
  '2. `ids` 只能使用下面出现过的 id，**不得编造**；每组**至少两条**。',
  '3. `title` 是这篇笔记的主题（一句短语，不是日期）；`reason` 用一句话说清你把它们看成同一件事的依据。',
  '4. 宁可少分组也不要硬凑：看不出关联时给 `{"groups":[]}`，这比一个勉强的组合有用。',
  '5. 最多 5 组，按你确信的程度从高到低。',
].join('\n');

/**
 * Renders one request for suggested groupings.
 *
 * The records are shown with their ids because the answer has to name them: the
 * interface keeps only the ids it recognises, so a group that names something it
 * never sent simply disappears.
 */
export const proposeGroupsPrompt: PromptModule<ProposeGroupsInput> = {
  id: 'propose-groups',
  version: '1',

  build: ({ records }) => {
    const shown = records.slice(0, MAX_PROPOSED_RECORDS);
    const lines = shown.map((record) =>
      record.day === ''
        ? `- id: ${record.id}\n  ${record.text.replace(/\n/g, '\n  ')}`
        : `- id: ${record.id}（${record.day}）\n  ${record.text.replace(/\n/g, '\n  ')}`,
    );

    return [
      INSTRUCTIONS,
      '',
      `这些记录还没有去处（共 ${shown.length} 条）：`,
      lines.join('\n'),
    ].join('\n');
  },
};
