// [文稿页 / 旧知识] - 从"从前写过、和现在这件事有共同标签或引用"的记录里，挑出现在真用得上的几条。
//
// Inputs:
//   - subject: { title: string; excerpt: string } - 正在写的那篇（标题 + 开头一段）。
//   - today: string - 本地日期 `YYYY-MM-DD`。
//   - candidates: readonly OldKnowledgeLine[] - 程序按"共同标签/共同引用 + 够旧 + 还没互相引用"
//     挑出的候选，最多 MAX_OLD_CANDIDATES 条；每条带它多久以前（`ageDays`）和**为什么在名单上**
//     （`reason`，程序的说法，例如"共同标签 #工作 · 久未回顾"）。
// Outputs:
//   - **只有一段 JSON**：`{"useful":[{"id":"…","why":"…"}]}`。`id` 必须是输入里出现过的；
//     一条都用不上就给空数组。界面只认它见过的 id，材料本身**由程序**去取（`ADR-0027`/`ADR-0072`），
//     引用写进正文是用户自己按下的那一下。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import { clampPickLimit } from './pick-limit';
import type { PromptModule } from '../types/promptTypes';

/** One old document the agent may point at. */
export interface OldKnowledgeLine {
  /** Namespaced id — `journal:<id>` or `note:<slug>`. */
  readonly id: string;
  readonly title: string;
  /** Local day it was written, `YYYY-MM-DD`. */
  readonly day: string;
  /** Whole days since that day. */
  readonly ageDays: number;
  /** Why the program put it on the list, in one Chinese phrase. */
  readonly reason: string;
  /** Its opening, so the agent judges content rather than a tag. */
  readonly excerpt: string;
}

/** Input accepted by {@link oldKnowledgePrompt}. */
export interface OldKnowledgePromptInput {
  readonly subject: { readonly title: string; readonly excerpt: string };
  readonly today: string;
  readonly candidates: readonly OldKnowledgeLine[];
  /** How many the answer may name (`F-IA-005` AC32); the ceiling by default. */
  readonly limit?: number;
}

/** How many candidates are sent: the graph already shortened the list. */
export const MAX_OLD_CANDIDATES = 12;

/** How many old documents are worth offering. "A few", not an archive. */
export const MAX_OLD_PICKS = 3;

/** Longest excerpt sent for one document. */
const EXCERPT_LIMIT = 300;

const instructionsFor = (limit: number): string =>
  [
  '用户正在写一件**新的事**，下面是从前的记录里、和它**有共同标签或共同引用**的那些。',
  '它们够旧（程序只挑两个月以前的），也还没有和这篇互相引用过。',
  '',
  '程序只知道"它们有共同的标签或引用"，不知道**现在到底用不用得上**——那是你要回答的。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"useful":[{"id":"…","why":"…"}]}`。',
  '2. `id` 只能使用下面出现过的，**不得编造**；一条都用不上就给 `{"useful":[]}`。',
  `3. 最多 ${limit} 条，按"现在最用得上"从高到低。`,
  '4. `why` 一句话说清**它和现在这件事怎么连上**（当年解决过同一个问题 / 已经写过一半的结论 /',
  '   同一个人或同一个项目），不要复述"有共同标签"——那是程序已经说过的话。',
  '5. 只是碰巧有同一个常用标签、内容上用不上的，不要列；宁可少给。',
].join('\n');

/**
 * Renders one request for the old notes a new piece of work should know about.
 *
 * The candidates come from the user's own edges, and the prompt says so: the
 * agent is not being asked to search, it is being asked whether the connection
 * the graph found still holds.
 */
export const oldKnowledgePrompt: PromptModule<OldKnowledgePromptInput> = {
  id: 'old-knowledge',
  version: '1',

  build: ({ subject, today, candidates, limit }) => {
    const ask = clampPickLimit(limit, MAX_OLD_PICKS);
    const shown = candidates.slice(0, MAX_OLD_CANDIDATES);
    const lines = shown.map((candidate) =>
      [
        `- id: ${candidate.id}（${candidate.day} · ${candidate.ageDays} 天前）`,
        `  为什么在名单上：${candidate.reason}`,
        `  ${candidate.title}`,
        `  ${candidate.excerpt.slice(0, EXCERPT_LIMIT).replace(/\n/g, '\n  ')}`,
      ].join('\n'),
    );

    return [
      instructionsFor(ask),
      '',
      `今天是 ${today}。`,
      `正在写的是：《${subject.title}》`,
      subject.excerpt.slice(0, EXCERPT_LIMIT).replace(/\n/g, '\n'),
      '',
      `从前的记录（共 ${shown.length} 条）：`,
      lines.join('\n'),
    ].join('\n');
  },
};
