import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { WorkspaceAnswer } from '../hooks/use-workspace-answer';
import { sourcesNewToTurn } from '../model/follow-up-material';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface WorkspaceAnswerCardProps {
  /** The exchange so far, oldest first (`F-IA-003`). */
  readonly turns: readonly WorkspaceAnswer[];
  /** Whether an answer is being produced right now. */
  readonly isAsking?: boolean;
  /** Asks a follow-up about the same material. */
  readonly onFollowUp?: ((question: string) => void) | undefined;
  /** Writes the exchange as a note, when the user asks for that. */
  readonly onSave?: (() => void) | undefined;
  /** Adds the exchange to an existing note, when the user asks for that. */
  readonly onAppend?: (() => void) | undefined;
  /**
   * Offers to turn what is still to do into tasks (`F-LR-003` US3.3).
   *
   * Passed in rather than decided here: a card that decided by itself that an
   * answer contains work would be reading the agent's prose as a contract. The
   * caller knows whether the answer has such lines — a review does, a question
   * usually does not.
   */
  readonly onMakeTasks?: (() => void) | undefined;
  /** Dismisses it, and forgets the exchange. */
  readonly onDismiss: () => void;
}

/**
 * The answer to a question, with the material it came from (`F-IA-003`).
 *
 * A conversation rather than a paragraph: "那第二点呢？" is the normal next move
 * after an answer, and an interface that throws the first question away to ask
 * it makes the user do the remembering.
 *
 * The sources are listed rather than described, and only once: a turn is
 * answered from one list, so repeating it under every answer would be noise.
 * A follow-up may bring documents the conversation had not seen (`B5`,
 * `ADR-0177`), and when it does, the card says so in one line — an answer that
 * cited a document the reader never agreed to send, with no sign that the
 * material changed, would be the interface hiding its own work.
 *
 * @param props - Component props.
 * @returns The rendered card, or nothing when there is no exchange yet.
 */
const WorkspaceAnswerCard = ({
  turns,
  isAsking = false,
  onFollowUp,
  onSave,
  onAppend,
  onMakeTasks,
  onDismiss,
}: WorkspaceAnswerCardProps) => {
  const [draft, setDraft] = useState('');
  const latest = turns.at(-1);

  if (latest === undefined) {
    return null;
  }

  /** What this question brought in that the one before it had not seen. */
  const brought =
    turns.length < 2
      ? []
      : sourcesNewToTurn(turns[turns.length - 2]?.sources ?? [], latest.sources);

  const send = () => {
    const question = draft.trim();
    if (question === '' || onFollowUp === undefined || isAsking) {
      return;
    }
    setDraft('');
    onFollowUp(question);
  };

  return (
    <section aria-label="问答" className="mb-6 border-y border-border-toolbar py-5">
      <div className="flex items-start gap-2">
        <Sparkles size={16} strokeWidth={1.6} aria-hidden="true" className="mt-1 text-brand-primary" />
        <div className="min-w-0 flex-1">
          {turns.map((turn, index) => (
            <div key={`${index}:${turn.question}`} className={index === 0 ? undefined : 'mt-4'}>
              <p className="text-label text-text-disabled">{turn.title}</p>
              <p className="mt-1 whitespace-pre-wrap font-content text-body text-text-primary">
                {turn.text}
              </p>
            </div>
          ))}

          {latest.sources.length > 0 && (
            <>
              {brought.length > 0 && (
                <p className="mt-3 text-label text-text-disabled">
                  这一问又找了 {brought.length} 篇，材料共 {latest.sources.length} 篇。
                </p>
              )}
              <ol className="mt-3 space-y-0.5 text-label text-text-secondary">
              {latest.sources.map((source, index) => (
                <li key={`${index}:${source.label}`} className="truncate">
                  [{index + 1}] {source.label}
                  {source.day === '' ? '' : ` · ${source.day}`}
                  {/*
                    A neighbour is not something the period contained, and the
                    reader is told: an answer that cited it silently would be
                    claiming to have found it in this stretch of time.
                  */}
                  {source.related === true && (
                    <span className="ml-1 text-text-disabled">（相邻）</span>
                  )}
                </li>
              ))}
              </ol>
            </>
          )}

          {isAsking && <p className="mt-3 text-label text-text-disabled">正在回答…</p>}

          {/*
            Asking again is the same act as asking, so it is the same input: the
            material stays, the conversation grows.
          */}
          {onFollowUp !== undefined && (
            <div
              data-field
              className="mt-3 flex items-center gap-2 rounded-control bg-bg-ui px-3 py-1.5"
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    send();
                  }
                }}
                aria-label="继续问"
                placeholder="继续问…"
                className="w-full bg-transparent text-small text-text-primary outline-none placeholder:text-text-disabled"
              />
              <button
                type="button"
                onClick={send}
                disabled={isAsking || draft.trim() === ''}
                className="shrink-0 text-label text-text-secondary transition-colors hover:text-text-primary disabled:opacity-40"
              >
                追问
              </button>
            </div>
          )}

          {/*
            An answer is worth keeping, and keeping it is a decision: nothing is
            written to the workspace until the user says so. Two shapes of
            keeping — a note of its own, or a section of the note that subject
            already has — because a workspace that grows a file per question is
            a workspace nobody can find anything in.
          */}
          {(onSave !== undefined || onAppend !== undefined || onMakeTasks !== undefined) && (
            <div className="mt-3 flex gap-2">
              {onSave !== undefined && (
                <button
                  type="button"
                  onClick={onSave}
                  className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                >
                  存成文稿
                </button>
              )}
              {onAppend !== undefined && (
                <button
                  type="button"
                  onClick={onAppend}
                  className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                >
                  追加到文稿
                </button>
              )}
              {/*
                A review's last two sections are work somebody means to do
                (`F-LR-003` US3.3). Keeping them as a note leaves them prose;
                this is the exit that puts them where the task list reads.
              */}
              {onMakeTasks !== undefined && (
                <button
                  type="button"
                  onClick={onMakeTasks}
                  className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                >
                  变成待办
                </button>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="收起回答"
          className="shrink-0 rounded-full p-1 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <X size={14} />
        </button>
      </div>
    </section>
  );
};

export default WorkspaceAnswerCard;
