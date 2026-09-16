// [时间线条目 / AI 对话] - 围绕一条条目与用户对话，并在需要时给出可采纳的改写。
//
// Inputs:
//   - content: string - 条目的当前文本。
//   - instruction: string - 用户这一轮的要求或问题。
//   - transcript: readonly ConversationTurn[] - 之前的对话，最早的一轮在前。
// Outputs:
//   - 一段回答。若用户要求改写，改写后的**完整**文本放在一个 ``` 代码块里，
//     块内只有文本本身；解释、评价、追问放在代码块之外。
//     界面把代码块里的内容作为"用这段替换条目"的候选，块外的文字只作参考。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { ConversationTurn } from '../types/conversationTypes';
import type { PromptModule } from '../types/promptTypes';

/** Input accepted by {@link conversationPrompt}. */
export interface ConversationInput {
  /** The entry's current text. */
  readonly content: string;
  /** What the user just asked for. */
  readonly instruction: string;
  /** Earlier turns, oldest first. */
  readonly transcript: readonly ConversationTurn[];
}

/**
 * How many earlier turns are sent.
 *
 * A conversation is worth keeping, but not worth paying for twice: older turns
 * are dropped from the prompt rather than truncated mid-sentence, and the entry
 * itself is always included, so the material never falls out of context.
 */
export const MAX_PROMPT_TURNS = 8;

const INSTRUCTIONS = [
  '你是用户笔记的编辑伙伴。下面给出「当前内容」，然后是你和用户的对话。',
  '',
  '要求：',
  '1. 直接回应最新一条要求，不要客套，不要复述用户的话。',
  '2. 如果用户要求改写，请给出改写后的**完整**文本，放在一个 ``` 代码块里，块内只有文本本身。',
  '3. 代码块之外的文字用来解释、比较或提问，可以随意写。',
  '4. 保持原意，不要添加原文没有的事实。',
  '5. 保留原有的 Org Mode 标记：列表符号、复选框、标签、链接。',
  '6. 保持原文的语言；用户用中文提问就用中文回答。',
].join('\n');

/**
 * Renders one turn of a conversation about an entry.
 *
 * @param turn - Speaker and text.
 * @returns A line of the transcript.
 */
const renderTurn = (turn: ConversationTurn): string =>
  `${turn.role === 'user' ? '用户' : '你'}：${turn.text}`;

/**
 * Talks with the user about one entry.
 *
 * The transcript is replayed on every call because a local agent is invoked per
 * prompt and holds no session of its own — the conversation is OrgDown's, not
 * the agent's.
 */
export const conversationPrompt: PromptModule<ConversationInput> = {
  id: 'conversation',
  version: '1',

  build: ({ content, instruction, transcript }) => {
    const recent = transcript.slice(-MAX_PROMPT_TURNS);
    const history =
      recent.length === 0
        ? '（还没有对话，这是第一轮。）'
        : recent.map(renderTurn).join('\n');

    return [
      INSTRUCTIONS,
      '',
      '当前内容：',
      content,
      '',
      '对话：',
      history,
      '',
      `用户：${instruction}`,
    ].join('\n');
  },
};
