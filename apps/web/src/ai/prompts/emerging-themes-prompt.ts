// [洞察页 / 新兴主题] - 从"程序数出来的词"里挑出真的在形成的东西，并给它起一个名字。
//
// Inputs:
//   - today: string - 本地日期 `YYYY-MM-DD`。
//   - themes: readonly ThemeCandidateLine[] - 程序数出来的候选：一个词 + 最近 30 天里
//     写过它的几篇文档（最常见的在前），最多 MAX_THEME_CANDIDATES 个词、每个词最多
//     MEMBERS_SHOWN 篇原文。
// Outputs:
//   - **只有一段 JSON**：`{"themes":[{"id":"<词>","name":"<建议的名字>","why":"…"}]}`。
//     `id` 只能是被数出来的那个词；`name` 会变成写进文件的标签名（不要空格、不要 #、
//     尽量短），`why` 一句话说这个主题是什么。界面只认它见过的词，文档本身**由程序**去取
//     （`ADR-0027`/`ADR-0071`），所以这段回答不会直接落盘——写不写是用户按下的那一下。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import { clampPickLimit } from './pick-limit';
import type { PromptModule } from '../types/promptTypes';

/** One document that carries a candidate word. */
export interface ThemeMemberLine {
  /** Namespaced id, so a proposal can be opened. */
  readonly id: string;
  readonly title: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Its opening, so the agent judges content rather than a word count. */
  readonly excerpt: string;
}

/** One word the recent writing keeps returning to. */
export interface ThemeCandidateLine {
  /** The word itself — the only id an answer may name. */
  readonly id: string;
  /** How many documents in the window mention it. */
  readonly count: number;
  /** The most recent day among them. */
  readonly latest: string;
  readonly members: readonly ThemeMemberLine[];
}

/** Input accepted by {@link emergingThemesPrompt}. */
export interface EmergingThemesPromptInput {
  readonly today: string;
  readonly themes: readonly ThemeCandidateLine[];
  /** How many the answer may name (`F-IA-005` AC32); the ceiling by default. */
  readonly limit?: number;
}

/**
 * How many candidate words are sent.
 *
 * The list is already the result of counting; past a handful it stops being
 * "something is emerging" and becomes a list of words the user could have found
 * by searching.
 */
export const MAX_THEME_CANDIDATES = 8;

/** How many themes are worth naming at once. */
export const MAX_THEME_PROPOSALS = 3;

/** How many documents are shown for each candidate word. */
export const MEMBERS_SHOWN = 4;

/** Longest excerpt sent for one document. */
const EXCERPT_LIMIT = 240;

/** Longest suggested name kept, in characters. */
const NAME_LIMIT = 24;

const instructionsFor = (limit: number): string =>
  [
  '用户想要的是：**我最近反复在写、但还没有给它起名字的那件事是什么**。',
  '',
  '下面的候选是**数出来的**：某个词在最近一个月的几篇不同记录里都出现过。数数只能说明',
  '「这个字反复出现」，说明不了它是不是一件事——所以需要你读一眼这些记录，判断：',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"themes":[{"id":"…","name":"…","why":"…"}]}`。',
  '2. `id` 只能用下面出现过的词，**不得编造**；没有一件事在形成就给 `{"themes":[]}`。',
  `3. 最多 ${limit} 条，按"最像一件正在形成的事"从高到低。`,
  `4. \`name\` 会**直接变成写进文件的标签**：不要 \`#\`、不要空格、不超过 ${NAME_LIMIT} 个字，`,
  '   尽量用用户自己已经在用的词（如果这些记录里出现过某个说法，就用那个说法）。',
  '5. `why` 一句话说清这个主题是什么（"你在反复琢磨 X 和 Y 的关系"），不要复述词频。',
  '6. 只是同一个常用字碰巧出现（"问题""时候""记录"这类），不要列。',
].join('\n');

/**
 * Renders one request for the themes emerging in recent writing.
 *
 * The candidate word is the id because that is what the program counted, and
 * the documents are shown as evidence: the whole point of asking a reader is
 * that a word count cannot tell whether there is a subject behind the word.
 */
export const emergingThemesPrompt: PromptModule<EmergingThemesPromptInput> = {
  id: 'emerging-themes',
  version: '1',

  build: ({ today, themes, limit }) => {
    const ask = clampPickLimit(limit, MAX_THEME_PROPOSALS);
    const shown = themes.slice(0, MAX_THEME_CANDIDATES);
    const blocks = shown.map((theme) => {
      const members = theme.members
        .slice(0, MEMBERS_SHOWN)
        .map(
          (member) =>
            `  - ${member.day} ${member.title}\n    ${member.excerpt
              .slice(0, EXCERPT_LIMIT)
              .replace(/\n/g, '\n    ')}`,
        );
      const rest = theme.members.length - members.length;
      return [
        `- id: ${theme.id}（出现在 ${theme.count} 篇里，最近一次 ${theme.latest}）`,
        ...members,
        ...(rest > 0 ? [`  - （还有 ${rest} 篇没列出）`] : []),
      ].join('\n');
    });

    return [
      instructionsFor(ask),
      '',
      `今天是 ${today}。`,
      '',
      `最近一个月里反复出现的词（共 ${shown.length} 个）：`,
      blocks.join('\n'),
    ].join('\n');
  },
};
