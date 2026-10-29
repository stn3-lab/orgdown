import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { useJournalRepository } from '@/app/providers/use-workspace-repositories';
import type { ChatAskState } from './use-chat-ask';

/** How a capture is written into the box: `记住：买燕麦奶`. */
const CAPTURE_PREFIX = /^记住[:：]\s*/u;

/** How a change request is written into the box: `改：把标题改小写`. */
const REVISE_PREFIX = /^改[:：]\s*/u;

/** How a draft request is written into the box: `写：把这周写成一篇文章`. */
const DRAFT_PREFIX = /^写(?:一份)?[:：]\s*/u;

/** What the box is about to do with what is in it (`ADR-0286`). */
export type ChatMode = 'ask' | 'edit' | 'write';

/**
 * Which verb the current draft would run.
 *
 * Reading it from the text rather than keeping a second piece of state means the
 * tabs and the box can never disagree: a draft typed as `改：…` is a change
 * request whichever way it got that prefix.
 *
 * @param draft - What is typed right now.
 * @returns The verb the send button would use.
 */
export const chatModeOf = (draft: string): ChatMode => {
  if (REVISE_PREFIX.test(draft)) {
    return 'edit';
  }
  return DRAFT_PREFIX.test(draft) ? 'write' : 'ask';
};

/**
 * Rewrites a draft for another verb, keeping the words.
 *
 * A capture (`记住：…`) is not one of the three verbs: switching away from it
 * drops the prefix, because the tab says what the box would do and a capture is
 * not what the tabs are offering.
 *
 * @param draft - What is typed right now.
 * @param mode - The verb the tabs are switching to.
 * @returns The draft with exactly that verb's prefix.
 */
export const withChatMode = (draft: string, mode: ChatMode): string => {
  const body = draft.replace(CAPTURE_PREFIX, '').replace(REVISE_PREFIX, '').replace(DRAFT_PREFIX, '');
  if (mode === 'edit') {
    return `改：${body}`;
  }
  return mode === 'write' ? `写：${body}` : body;
};

/** What the box can do with a change request. */
export interface ChatReviseIntent {
  /** Whether there is a document to change. */
  readonly isAvailable: boolean;
  /**
   * Asks for a pass over the open document.
   * @param instruction - What should change.
   */
  readonly ask: (instruction: string) => void;
}

/** What the box can do with a draft request. */
export interface ChatDraftIntent {
  /**
   * Asks for a draft from the attached material, or from a search when there is
   * none.
   *
   * @param instruction - What the output should be.
   * @param attached - Material the chips are carrying right now.
   */
  readonly ask: (instruction: string, attached: readonly WorkspaceAnswerSource[]) => void;
}

/** One box, behaving the same wherever it is standing. */
export interface ChatComposerState {
  /** What is typed right now. */
  readonly draft: string;
  /** Replaces what is typed. */
  readonly setDraft: (value: string) => void;
  /** What the last action did, for `role="status"`. */
  readonly notice: string;
  /**
   * Sends what is in the box: a capture when it is prefixed, a question
   * otherwise.
   *
   * @param attached - Material the chips are carrying at this moment.
   */
  readonly send: (attached: readonly WorkspaceAnswerSource[]) => Promise<void>;
}

/**
 * The chat's one box (`F-IA-009`).
 *
 * Both placements share it, because a home surface and a dock that behaved even
 * slightly differently would be two products: `Enter` sends, `Shift+Enter` adds
 * a line (the shells wire the keys), 「记住：…」 writes to the timeline, 「改：…」
 * changes the document on screen, and anything else is a question.
 *
 * @param answer - The exchange the question goes into.
 * @param revise - Where a change request goes, when there is anywhere for it.
 * @param draftIntent - Where a draft request goes.
 * @returns What is typed, what just happened, and the one action.
 */
export const useChatComposer = (
  answer: ChatAskState,
  revise?: ChatReviseIntent,
  draftIntent?: ChatDraftIntent,
): ChatComposerState => {
  const repository = useJournalRepository();
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');

  /**
   * Writes what the user asked to keep into the timeline.
   *
   * The same writer the composer and the capture window use, so an entry made
   * here is the same entry — and `Cmd+Z` takes it back like any other write.
   *
   * @param text - The words after the prefix.
   */
  const capture = useMemoizedFn(async (text: string) => {
    const written = await repository.capture(text);
    setNotice(written === null ? '没有记下：内容为空。' : '已记进随记。');
  });

  const send = useMemoizedFn(async (attached: readonly WorkspaceAnswerSource[]) => {
    const text = draft.trim();
    if (text === '') {
      return;
    }

    const captureMatch = CAPTURE_PREFIX.exec(text);
    if (captureMatch !== null) {
      const kept = text.slice(captureMatch[0].length).trim();
      setDraft('');
      if (kept === '') {
        setNotice('没有记下：内容为空。');
        return;
      }
      await capture(kept);
      return;
    }

    const reviseMatch = REVISE_PREFIX.exec(text);
    if (reviseMatch !== null) {
      const instruction = text.slice(reviseMatch[0].length).trim();
      setDraft('');
      if (instruction === '') {
        setNotice('没有说要改什么。');
        return;
      }
      if (revise === undefined || !revise.isAvailable) {
        // Changing needs something to change, and the chip row says whether
        // there is: a change request with nothing open explains itself rather
        // than failing quietly.
        setNotice('改哪一篇？先打开一篇文稿，再说要改什么。');
        return;
      }
      setNotice('');
      revise.ask(instruction);
      return;
    }

    const draftMatch = DRAFT_PREFIX.exec(text);
    if (draftMatch !== null) {
      const instruction = text.slice(draftMatch[0].length).trim();
      setDraft('');
      if (instruction === '') {
        setNotice('没有说要写什么。');
        return;
      }
      if (draftIntent === undefined) {
        setNotice('这个界面还不能起草。');
        return;
      }
      setNotice('');
      draftIntent.ask(instruction, attached);
      return;
    }

    setDraft('');
    setNotice('');
    await answer.ask(text, attached);
  });

  return { draft, setDraft, notice, send };
};
