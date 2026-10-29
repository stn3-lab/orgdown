import { useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import type { ConversationTurn } from '@/ai/types/conversationTypes';
import { extractProposedRewrite } from '../model/proposed-rewrite';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface ConversationThreadProps {
  /** Turns so far, oldest first. */
  readonly turns: readonly ConversationTurn[];
  /** Whether a request is in flight. */
  readonly isSending: boolean;
  /** Whether stored history has been read yet. */
  readonly isHistoryLoaded: boolean;
  /** Sends the next instruction. */
  readonly send: (instruction: string) => void;
  /** Replaces the entry with a version from the conversation. */
  readonly apply: (text: string) => void;
  /** Hides the conversation. */
  readonly close: () => void;
}

/**
 * A conversation about one block (`F-IA-007`).
 *
 * It expands under the block rather than opening a dialog, because the material
 * being discussed has to stay in view — that is the whole reason to talk about a
 * paragraph instead of retyping it.
 *
 * @param props - Component props.
 * @returns The rendered conversation.
 */
const ConversationThread = ({
  turns,
  isSending,
  isHistoryLoaded,
  send,
  apply,
  close,
}: ConversationThreadProps) => {
  const [draft, setDraft] = useState('');

  const submit = () => {
    const instruction = draft.trim();
    if (instruction === '' || isSending) {
      return;
    }
    send(instruction);
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isImeComposing(event)) {
      return;
    }
    // Enter sends, Shift+Enter keeps the newline: the same contract the
    // composer uses, so the page has one muscle memory rather than two.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  return (
    <section
      aria-label="与 AI 对话"
      className="mt-2 rounded-[8px] border border-border-subtle bg-bg-subtle/60 p-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-label font-medium text-text-secondary">
          {isSending ? '正在等待回答…' : '与 AI 对话'}
        </span>
        <button
          type="button"
          aria-label="关闭对话"
          onClick={close}
          className="rounded-full p-1 text-text-disabled transition-colors hover:bg-bg-subtle hover:text-text-secondary"
        >
          <X size={14} />
        </button>
      </div>

      {/*
        Logged, not just listed: an answer arrives while the user is looking
        somewhere else, and a screen reader has to hear it (`F-IA-001` AC7).
      */}
      <div
        role="log"
        aria-live="polite"
        aria-label="对话记录"
        className="mt-2 space-y-2 text-small"
      >
        {isHistoryLoaded && turns.length === 0 && (
          <p className="text-text-disabled">
            说说你想怎么改，或者问它一个问题。回答里的代码块可以直接替换条目。
          </p>
        )}

        {turns.map((turn, index) => {
          const rewrite = turn.role === 'agent' ? extractProposedRewrite(turn.text) : null;
          return (
            <div
              // Turns are append-only, so the index is a stable identity here.
              key={`${turn.role}-${index}`}
              className={
                turn.role === 'user'
                  ? 'rounded-[8px] bg-bg-ui/60 px-3 py-2 text-text-primary'
                  : 'rounded-[8px] bg-bg-subtle px-3 py-2 text-text-primary'
              }
            >
              <p className="text-label text-text-disabled">
                {turn.role === 'user' ? '你' : (turn.agent ?? 'agent')}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap">{turn.text}</p>
              {rewrite !== null && (
                <button
                  type="button"
                  onClick={() => apply(rewrite)}
                  className="mt-2 rounded-full border border-border-default px-3 py-0.5 text-label font-medium text-text-secondary transition-colors hover:bg-bg-subtle hover:text-text-primary"
                >
                  用这段替换条目
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-end gap-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          aria-label="对 AI 说点什么"
          placeholder="写得更生动一点…"
          className="min-h-[2.25rem] flex-1 resize-none rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 text-small text-text-primary outline-none placeholder:text-text-disabled"
        />
        <button
          type="button"
          onClick={submit}
          disabled={isSending || draft.trim() === ''}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          发送
        </button>
      </div>

      <p className="mt-1 text-label text-text-disabled">
        Enter 发送 · Shift + Enter 换行 · Esc 关闭 · 对话保存在 .orgdown/ai/
      </p>
    </section>
  );
};

export default ConversationThread;
