import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import WorkspaceAnswerCard from '@/features/ai-search/components/WorkspaceAnswerCard';
import AppendToNoteDialog from '@/features/ai-search/components/AppendToNoteDialog';
import { useChatAsk } from '../hooks/use-chat-ask';
import {
  chatModeOf,
  useChatComposer,
  withChatMode,
  type ChatMode,
} from '../hooks/use-chat-composer';
import { useHomeSummary } from '../hooks/use-home-summary';
import { useSaveAnswer } from '../hooks/use-save-answer';
import { useChatDraft } from '../hooks/use-chat-draft';
import ConversationMenu from './ConversationMenu';
import { PageShell } from '@/shared/components/layouts/PageFrame';
import { isImeComposing } from '@/shared/lib/dom/ime';

/** The two verbs the opening surface can complete without an open document. */
const HOME_MODES: readonly {
  readonly id: Extract<ChatMode, 'ask' | 'write'>;
  readonly label: string;
  readonly placeholder: string;
}[] = [
  { id: 'ask', label: '问', placeholder: '问点什么…' },
  { id: 'write', label: '写', placeholder: '写一篇什么…' },
];

/**
 * The chat as the app's opening surface (`F-IA-009`, `ADR-0026`).
 *
 * Opt-in per workspace: with `chatPlacement: 'home'` the start address *is* this
 * — a box with the caret already in it, and one line under it saying what today
 * holds. The timeline is one click away and unchanged, because a chat that
 * replaced the notes would be a different product.
 *
 * Nothing is attached here: the surface is not standing on a page, so a question
 * retrieves the way the search box does and lists what it read (`F-IA-003`).
 *
 * @returns The rendered home surface.
 */
const ChatHome = () => {
  const answer = useChatAsk();
  const draft = useChatDraft();
  // Drafting belongs to both surfaces: it needs material, not a page.
  const composer = useChatComposer(answer, undefined, {
    ask: (instruction, attached) => {
      void draft.draft(instruction, attached);
    },
  });
  const summary = useHomeSummary();
  const saver = useSaveAnswer();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mode = chatModeOf(composer.draft);
  const modeOption = HOME_MODES.find((option) => option.id === mode) ?? HOME_MODES[0];

  /*
   * The caret is already in the box, which is the promise this surface makes:
   * open the app, type, done. Focused here rather than with `autoFocus`, so it
   * happens when this surface is the one being shown.
   */
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <PageShell className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-center px-[var(--app-page-gutter)] py-16">
      <p className="mb-2 text-caption font-medium tracking-[0.08em] text-text-secondary">
        orgdown
      </p>
      <h1 className="text-page-title font-semibold leading-[1.2] tracking-[-0.035em] text-text-primary sm:text-h1-m">
        有什么想法？丢给我就好。
      </h1>

      {/*
        The same conversation control as the dock (`ADR-0040`): the home surface
        asks the same question — which conversation is this box writing into —
        and answering it in two places differently is how two answers appear.
      */}
      <div className="mt-3 flex items-center gap-1">
        <ConversationMenu conversations={answer.conversations} />
      </div>

      <div
        data-field
        className="mt-6 rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-surface px-4 py-3 shadow-card backdrop-blur-xl"
      >
        <div role="tablist" aria-label="对话动作" className="mb-2 flex items-center gap-1">
          {HOME_MODES.map((option) => {
            const selected = mode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  composer.setDraft(withChatMode(composer.draft, option.id));
                  inputRef.current?.focus();
                }}
                className={`h-6 rounded-full px-2.5 text-label transition-colors ${
                  selected
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <textarea
          ref={inputRef}
          value={composer.draft}
          onChange={(event) => composer.setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (isImeComposing(event)) {
              return;
            }
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void composer.send([]);
            }
          }}
          rows={3}
          aria-label="对工作区说话"
          placeholder={modeOption.placeholder}
          className="w-full resize-none bg-transparent text-body leading-relaxed text-text-primary outline-none placeholder:text-text-disabled"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="发送"
            onClick={() => {
              void composer.send([]);
            }}
            className="shrink-0 rounded-full bg-brand-primary p-2 text-on-accent transition-opacity hover:opacity-90"
          >
            <Send size={16} />
          </button>
        </div>
      </div>

      {composer.notice !== '' && (
        <p role="status" className="mt-3 text-small text-text-secondary">
          {composer.notice}
        </p>
      )}

      {(draft.isDrafting || draft.outcome !== null) && (
        <p role="status" className="mt-3 text-small text-text-secondary">
          {draft.isDrafting && '正在起草…'}
          {draft.outcome?.kind === 'written' && (
            <>
              已起草：
              <Link
                to={`/notes/${encodeURIComponent(draft.outcome.slug)}`}
                className="underline decoration-dotted underline-offset-2 hover:text-text-primary"
              >
                {draft.outcome.title}
              </Link>
            </>
          )}
          {draft.outcome?.kind === 'explained' && (
            <span className="whitespace-pre-wrap">{draft.outcome.text}</span>
          )}
        </p>
      )}

      <p className="mt-4 text-small text-text-disabled">
        今天 {summary.today} 条记录 · {summary.open} 件待办 ·{' '}
        <Link to="/timeline" className="underline decoration-dotted underline-offset-2 hover:text-text-secondary">
          打开随记
        </Link>
      </p>

      {answer.turns.length > 0 && (
        <div className="mt-8">
          <WorkspaceAnswerCard
            turns={answer.turns}
            isAsking={answer.isAsking}
            onFollowUp={(question) => {
              void answer.followUp(question);
            }}
            // The answer can become an output, the same way it can in the dock.
            onSave={() => {
              void saver.save(answer.turns);
            }}
            onAppend={saver.startAppend}
            onDismiss={answer.clear}
          />
          {saver.outcome !== null && (
            <p role="status" className="mt-2 text-small text-text-secondary">
              {saver.outcome.kind === 'created' ? '已存成文稿：' : '已追加到：'}
              <Link
                to={`/notes/${encodeURIComponent(saver.outcome.slug)}`}
                className="underline decoration-dotted underline-offset-2 hover:text-text-primary"
              >
                {saver.outcome.title}
              </Link>
            </p>
          )}
        </div>
      )}

      <AppendToNoteDialog
        open={saver.isPicking}
        onClose={saver.cancelAppend}
        onSelect={(slug, title) => {
          void saver.appendTo(slug, title, answer.turns);
        }}
      />
    </PageShell>
  );
};

export default ChatHome;
