// [洞察页 / 让 agent 提一提层级] - 给一组"还是平铺的"标签提几个可以归到一起的命名空间。
//
// Inputs:
//   - tags: readonly { name: string; count: number }[] - 还没有命名空间的标签（名字里没有 `/`），
//     按被用到的条目数从多到少，最多 MAX_GROUPING_TAGS 条。
//   - namespaces: readonly string[] - 工作区**已经在用**的命名空间，让 agent 优先往里归，
//     而不是再发明一个同义的名字。
// Outputs:
//   - **只有一段 JSON**：`{"groups":[{"name":"…","ids":["…"],"why":"…"}]}`。
//     `ids` 必须是输入里出现过的标签名；每组至少两个；`name` 是一个短语、不带 `/`；
//     没有值得归的组时是空数组。界面只用这份 JSON——名字与理由照抄，**标签由程序改写**
//     （`renameTag` 走普通写入路径，一次 `Cmd+Z` 退回），所以这段回答永远不直接落盘。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One tag the agent may group, as the prompt shows it. */
export interface GroupableTag {
  /** Tag name, without the `#`; this is the id the answer may use. */
  readonly name: string;
  /** How many entries carry it. */
  readonly count: number;
}

/** Input accepted by {@link tagGroupsPrompt}. */
export interface TagGroupsInput {
  /** Tags that carry no namespace yet, most used first. */
  readonly tags: readonly GroupableTag[];
  /** Namespaces the workspace already uses, e.g. `读书`. */
  readonly namespaces: readonly string[];
}

/**
 * How many tags are sent.
 *
 * A vocabulary of two hundred words is not a question a prompt can answer: the
 * answer would be a taxonomy of somebody's life. The page sends the ones with
 * the most behind them and says how many it left out.
 */
export const MAX_GROUPING_TAGS = 40;

/** Most groups the answer may contain. */
export const MAX_TAG_GROUPS = 5;

const INSTRUCTIONS = [
  '用户给笔记和条目贴了很多标签，其中一些**还是平铺的**（名字里没有 `/`）。',
  '请找出其中**可以归到同一个命名空间下**的标签——它们讲的是同一类事，只是当初各写各的。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"groups":[{"name":"…","ids":["…"],"why":"…"}]}`。',
  '2. `ids` 只能使用下面出现过的标签名，**不得编造**，也不要带 `#`；每组**至少两个**。',
  '3. `name` 是这一组的顶名（一个短语，**不要含 `/`**）：如果下面列出的已有命名空间里有合适的，',
  '   就用它——把标签归到用户已经在用的词下面，比再发明一个同义词有用。',
  '4. `why` 用一句话说清它们为什么是一类。',
  `5. 最多 ${MAX_TAG_GROUPS} 组，按你确信的程度从高到低。`,
  '6. 宁可少分组也不要硬凑：看不出哪几个是一类时给 `{"groups":[]}`。',
  '7. 不要建议改动已经在命名空间里的标签：只说平铺的这些。',
].join('\n');

/**
 * Renders one request for a suggested hierarchy.
 *
 * The tags are shown with their counts and their ids (the names themselves),
 * because the answer has to name them: the interface keeps only the ones it sent
 * and lets the rest disappear.
 */
export const tagGroupsPrompt: PromptModule<TagGroupsInput> = {
  id: 'tag-groups',
  version: '1',

  build: ({ tags, namespaces }) => {
    const shown = tags.slice(0, MAX_GROUPING_TAGS);
    const existing =
      namespaces.length === 0
        ? '（还没有命名空间）'
        : namespaces.map((namespace) => `- ${namespace}`).join('\n');

    return [
      INSTRUCTIONS,
      '',
      '已经在用的命名空间（合适的话，把标签归到它们下面）：',
      existing,
      '',
      `还没有归类的标签（共 ${shown.length} 个，括号里是条目数）：`,
      shown.map((tag) => `- ${tag.name}（${tag.count}）`).join('\n'),
    ].join('\n');
  },
};
