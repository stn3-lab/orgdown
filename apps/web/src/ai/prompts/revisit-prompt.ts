// [统计页 / 值得重温] - 让 agent 从"规则挑出来的候选"里挑出今天真正值得回头看的几条。
//
// Inputs:
//   - today: string - 本地日期 `YYYY-MM-DD`，用来说明"多久以前"。
//   - candidates: readonly RevisitCandidateLine[] - 程序按三条规则挑出的候选（还很旧、
//     没人指向它、还有没做完的事），最多 MAX_REVISIT_CANDIDATES 条，每条带上它为什么
//     被挑出来（`reason` 已经是给人看的中文短句）和多久以前（`ageDays`）。
// Outputs:
//   - **只有一段 JSON**：`{"picks":[{"id":"…","why":"…"}]}`。`id` 必须是输入里出现过的；
//     一条都不值得就回空数组。界面只认它见过的 id，理由照抄成卡片上的一句话，材料本身
//     **由程序**去取（见 ADR-0027/ADR-0036），所以这段回答不会直接落盘。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import { clampPickLimit } from './pick-limit';
import type { PromptModule } from '../types/promptTypes';

/** One document the agent may point at. */
export interface RevisitCandidateLine {
  /** Identifier the answer is allowed to name — `journal:<id>` or `note:<slug>`. */
  readonly id: string;
  /** What a reader recognises it by. */
  readonly title: string;
  /** `日` for a journal entry, `记` for a note: the two read differently. */
  readonly kind: 'journal' | 'note';
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Whole days since that day. */
  readonly ageDays: number;
  /** Why the program put it on the list, in one Chinese phrase. */
  readonly reason: string;
  /** Its opening, so the agent has something to judge by. */
  readonly snippet: string;
}

/** Input accepted by {@link revisitPrompt}. */
export interface RevisitPromptInput {
  /** Local day the question is asked on, `YYYY-MM-DD`. */
  readonly today: string;
  /** What the rules found, strongest first. */
  readonly candidates: readonly RevisitCandidateLine[];
  /**
   * How many the answer may name (`F-IA-005` AC32).
   *
   * What the user set in 设置 ▸ 洞察, so a smaller number is a smaller
   * **request** rather than a smaller answer to the same question. The default
   * is the ceiling this prompt always had.
   */
  readonly limit?: number;
}

/**
 * How many candidates are sent.
 *
 * The list is already the result of three rules; past a dozen it stops being a
 * shortlist and becomes a reading assignment, and the answer gets worse for it
 * (`ADR-0036` caps the same way for the same reason).
 */
export const MAX_REVISIT_CANDIDATES = 12;

/** How many documents are worth showing. "A few", not a reading list. */
export const MAX_REVISIT_PICKS = 5;

/** Longest excerpt sent for one document. */
const EXCERPT_LIMIT = 300;

const instructionsFor = (limit: number): string =>
  [
  '用户想知道：**今天值得回头看一眼的，是哪几份**。',
  '',
  '下面的候选是程序按三条规则挑出来的（很久没动过、还有人指着它、还有没做完的事），',
  '每一条都写了它为什么在名单上。规则只能看见**结构**（标签、引用、未完成的复选框、日期），',
  '看不见内容，所以它会把不重要的一并捞出来。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"picks":[{"id":"…","why":"…"}]}`。',
  '2. `id` 只能使用下面出现过的，**不得编造**；一条都不值得看就给 `{"picks":[]}`。',
  `3. 最多 ${limit} 条，按"现在最值得看"从高到低。`,
  '4. `why` 用一句话说清**现在为什么值得回头看**（它可能是某件事的源头、某个想法的最早一次、',
  '   或者今天正好要用的东西）——不要复述它为什么在名单上，那是程序已经说过的话。',
  '5. 只有"结构上可疑"、但内容上没什么可看的，不要列；宁可少给。',
  ].join('\n');

/**
 * Renders one request for what is worth going back to.
 *
 * Candidates are shown with their ids because the answer has to name them: the
 * interface keeps only the ids it recognises, and the documents themselves are
 * fetched by the program from what it sent.
 */
export const revisitPrompt: PromptModule<RevisitPromptInput> = {
  id: 'revisit',
  version: '1',

  build: ({ today, candidates, limit }) => {
    const ask = clampPickLimit(limit, MAX_REVISIT_PICKS);
    const shown = candidates.slice(0, MAX_REVISIT_CANDIDATES);
    const lines = shown.map((candidate) => {
      const what = candidate.kind === 'journal' ? '日' : '记';
      return [
        `- id: ${candidate.id}（${what} · ${candidate.day} · ${candidate.ageDays} 天前）`,
        `  为什么在名单上：${candidate.reason}`,
        `  ${candidate.title}`,
        `  ${candidate.snippet.slice(0, EXCERPT_LIMIT).replace(/\n/g, '\n  ')}`,
      ].join('\n');
    });

    return [
      instructionsFor(ask),
      '',
      `今天是 ${today}。`,
      '',
      `候选（共 ${shown.length} 份）：`,
      lines.join('\n'),
    ].join('\n');
  },
};
