// [对话框 / 找相关材料] - 让 agent 从候选材料里挑出和眼前这份真正相关的几份。
//
// Inputs:
//   - subject: { title: string; excerpt: string } - 眼前这份材料（正在写的那篇文稿，
//     或上下文里已有的材料），只有标题和开头一段。
//   - candidates: readonly { id: string; label: string; day: string; excerpt: string }[]
//     - 工作区里检索到的候选，最多 MAX_RELATED_CANDIDATES 份。
// Outputs:
//   - **只有一段 JSON**：`{"related":[{"id":"…","why":"…"}]}`。`id` 必须是输入里出现过的；
//     没有真正相关的就给空数组。界面只认它见过的 id，理由照抄，材料本身**由程序**去取
//     （见 ADR-0027/ADR-0038），所以这段回答不会直接落盘。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One document the agent may point at. */
export interface RelatedCandidate {
  /** Identifier the answer is allowed to name — an entry id or a note slug. */
  readonly id: string;
  /** What a reader recognises it by. */
  readonly label: string;
  /** Local day, `YYYY-MM-DD`, or `''` for a note. */
  readonly day: string;
  /** Its opening lines, so the agent has something to judge by. */
  readonly excerpt: string;
}

/** Input accepted by {@link suggestRelatedPrompt}. */
export interface SuggestRelatedInput {
  /** The material the user is looking at. */
  readonly subject: { readonly title: string; readonly excerpt: string };
  /** What the search found, in the order the workspace ranked it. */
  readonly candidates: readonly RelatedCandidate[];
}

/**
 * How many candidates are sent.
 *
 * The list is already the result of a search; past a dozen it stops being a
 * shortlist and becomes a reading assignment, and the answer gets worse for it.
 */
export const MAX_RELATED_CANDIDATES = 12;

/** How many suggestions are worth showing. */
export const MAX_RELATED_SUGGESTIONS = 5;

/** Longest excerpt sent for one document. */
const EXCERPT_LIMIT = 400;

const INSTRUCTIONS = [
  '用户正在写或者正在看一份材料，想看看自己的工作区里还有哪些**和它相关**的东西没被想起来。',
  '',
  '要求：',
  '1. 只回答一段 JSON，不要写别的字：`{"related":[{"id":"…","why":"…"}]}`。',
  '2. `id` 只能使用下面出现过的，**不得编造**；没找到真正相关的就给 `{"related":[]}`。',
  '3. `why` 用一句话说清相关在哪（同一个话题、同一个项目、补上了缺的那一块）。',
  `4. 最多 ${MAX_RELATED_SUGGESTIONS} 条，按相关程度从高到低。`,
  '5. 只是字面上像、但讲的不是一件事的，不要列。',
].join('\n');

/**
 * Renders one request for related material.
 *
 * Candidates are shown with their ids because the answer has to name them: the
 * interface keeps only the ids it recognises, so a suggestion about something it
 * never sent simply disappears, and the material itself is fetched by the
 * program from the documents it sent.
 */
export const suggestRelatedPrompt: PromptModule<SuggestRelatedInput> = {
  id: 'suggest-related',
  version: '1',

  build: ({ subject, candidates }) => {
    const shown = candidates.slice(0, MAX_RELATED_CANDIDATES);
    const lines = shown.map((candidate) => {
      const when = candidate.day === '' ? '' : `（${candidate.day}）`;
      return `- id: ${candidate.id}${when}\n  ${candidate.label}\n  ${candidate.excerpt
        .slice(0, EXCERPT_LIMIT)
        .replace(/\n/g, '\n  ')}`;
    });

    return [
      INSTRUCTIONS,
      '',
      `眼前这份材料：《${subject.title}》`,
      subject.excerpt.slice(0, EXCERPT_LIMIT).replace(/\n/g, '\n'),
      '',
      `工作区里搜到的候选（共 ${shown.length} 份）：`,
      lines.join('\n'),
    ].join('\n');
  },
};
