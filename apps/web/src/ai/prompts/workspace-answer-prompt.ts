// [时间线页 / 搜索问答] - 用检索到的条目与笔记回答一个问题，并给出引用编号；
// 追问时把此前的问答一起带上，让回答接着上文。
//
// Inputs:
//   - question: string - 用户的问题。
//   - sources: readonly WorkspaceAnswerSource[] - 检索到的材料，编号从 1 开始。
//   - history?: readonly WorkspaceTurn[] - 同一批材料下此前的问答，用于追问。
// Outputs:
//   - 一段回答。引用材料时用 [1]、[2] 这样的编号，对应下面材料的序号；
//     材料不足以回答时直接说明缺少什么，不要用常识补足。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One document handed to the agent as material. */
export interface WorkspaceAnswerSource {
  /**
   * `orgdown://` reference of the document, when it has one.
   *
   * Carried so a saved answer can link back to what it was based on; the prompt
   * itself never needs it.
   */
  readonly reference?: string;
  /** Title or first line, so the user can recognise it. */
  readonly label: string;
  /** Local day for a journal entry; empty for a note. */
  readonly day: string;
  /** The text itself. */
  readonly text: string;
  /**
   * Whether this came from the neighbourhood rather than from the query or the
   * period (`F-LR-003` US3.5).
   *
   * The reader is told, because "this is next to what you asked about" and
   * "this is what you asked about" are different claims, and an answer that
   * mixed them without saying so would be citing something it did not find.
   */
  readonly related?: boolean;
}

/** Input accepted by {@link workspaceAnswerPrompt}. */
export interface WorkspaceAnswerInput {
  readonly question: string;
  readonly sources: readonly WorkspaceAnswerSource[];
  /**
   * The exchange so far, when this question is a follow-up.
   *
   * A follow-up like "那第二点呢？" carries no material of its own: the whole
   * conversation is about what the first question retrieved.
   */
  readonly history?: readonly WorkspaceTurn[];
}

/** One answered question, as the next prompt sees it. */
export interface WorkspaceTurn {
  readonly question: string;
  readonly answer: string;
}

/**
 * How many documents are sent.
 *
 * The search already ranked them by being the ones that matched, so the first
 * few are the material; sending the whole result list would make the prompt
 * large for no gain in the answer.
 */
export const MAX_ANSWER_SOURCES = 8;

/** How much of one document is sent, in characters. */
export const MAX_SOURCE_CHARACTERS = 1200;

const INSTRUCTIONS = [
  '你是用户笔记库的检索助手。下面给出「问题」和「材料」，材料是用户自己写的条目与笔记。',
  '',
  '要求：',
  '1. 只根据材料回答；材料里没有的，就说材料里没有，不要用外部知识补足。',
  '2. 引用材料时写出来源编号，例如 [1]、[3]，编号对应材料的序号。',
  '3. 用问题所用的语言回答，简洁直接，不要把材料整段抄一遍。',
  '4. 如果问题与材料无关，说明这一点，并指出材料实际在讲什么。',
  '5. 如果上面有「此前的对话」，这次是追问：接着它回答，不要重复已经说过的内容。',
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
 * Answers a question from the documents a search found (`F-IA-003`).
 *
 * One-shot rather than a conversation: the question is about the workspace, and
 * the material is whatever the query selected, so there is no state to carry
 * between calls. What was sent is exactly what the interface lists as sources —
 * the agent cannot cite something the user cannot see.
 */
export const workspaceAnswerPrompt: PromptModule<WorkspaceAnswerInput> = {
  id: 'workspace-answer',
  version: '1',

  build: ({ question, sources, history = [] }) => {
    const material = sources.slice(0, MAX_ANSWER_SOURCES);
    const rendered =
      material.length === 0
        ? '（没有检索到材料。）'
        : material
            .map((source, index) => {
              const day = source.day === '' ? '' : `（${source.day}）`;
              return `[${index + 1}] ${source.label}${day}\n${shorten(source.text)}`;
            })
            .join('\n\n');

    /*
     * The history comes before the question and before the material, in the
     * order the conversation happened: what the agent said last time is context
     * for what "that second point" means now.
     */
    const earlier =
      history.length === 0
        ? []
        : [
            '此前的对话：',
            ...history.flatMap((turn) => [`用户：${turn.question}`, `你：${turn.answer}`]),
            '',
          ];

    return [...earlier, INSTRUCTIONS, '', `问题：${question}`, '', '材料：', rendered].join('\n');
  },
};
