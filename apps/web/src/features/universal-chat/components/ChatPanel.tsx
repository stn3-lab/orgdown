import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import WorkspaceAnswerCard from '@/features/ai-search/components/WorkspaceAnswerCard';
import AppendToNoteDialog from '@/features/ai-search/components/AppendToNoteDialog';
import DocumentEditReview from '@/features/ai-assist/components/DocumentEditReview';
import { contextSources } from '../model/context';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { parseReference } from '@orgdown/orgdown-core';
import { documentHref } from '@/shared/lib/org/document-href';
import { useChatAsk } from '../hooks/use-chat-ask';
import { chatModeOf, useChatComposer, withChatMode, type ChatMode } from '../hooks/use-chat-composer';
import { useChatContext } from '../hooks/use-chat-context';
import { useSaveAnswer } from '../hooks/use-save-answer';
import { useChatRevise } from '../hooks/use-chat-revise';
import { useChatDraft } from '../hooks/use-chat-draft';
import { useRelatedMaterial } from '../hooks/use-related-material';
import { useAutoHideScrollbar } from '@/shared/hooks/use-auto-hide-scrollbar';
import ConversationMenu from './ConversationMenu';
import { useChatPanel } from '../store/chat-panel-context';
import { isImeComposing } from '@/shared/lib/dom/ime';

/** The three verbs the box offers, in the order the prototype names them. */
const MODES: readonly {
  readonly id: ChatMode;
  readonly label: string;
  readonly placeholder: string;
  readonly hint: string;
}[] = [
  { id: 'ask', label: '问', placeholder: '问一个问题…', hint: '只读回答' },
  { id: 'edit', label: '改', placeholder: '描述要改哪里…', hint: '先提案，后写入' },
  { id: 'write', label: '写', placeholder: '描述要写什么…', hint: '新的一稿从草稿开始' },
];

/**
 * The docked chat (`F-IA-009`, `ADR-0026`).
 *
 * One box that can do two things today: **ask** about what the user is looking
 * at, and **记住** a thought. The chips above the box are the contract — what is
 * attached is what is sent, and taking a chip away takes the material away; with
 * nothing attached the question is retrieved like a search, and the answer lists
 * what it actually read.
 *
 * Creating is a direct write and changing is not (`ADR-0026`): a capture lands
 * immediately, because a new line costs nothing to ignore, while anything that
 * would rewrite what the user already has is not offered here yet.
 *
 * @returns The rendered panel.
 */
const ChatPanel = () => {
  const chat = useChatPanel();
  const { items, isLoading } = useChatContext();
  const answer = useChatAsk();
  const revise = useChatRevise(items);
  const draft = useChatDraft();
  const composer = useChatComposer(
    answer,
    { isAvailable: revise.isAvailable, ask: revise.revise },
    {
      ask: (instruction, attached) => {
        void draft.draft(instruction, attached);
      },
    },
  );
  const saver = useSaveAnswer();
  const related = useRelatedMaterial();
  /** The transcript scrolls; the chips, notices and composer stay put. */
  const transcript = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLTextAreaElement | null>(null);
  useAutoHideScrollbar(transcript);
  /** Stable, so the reset below runs when the page changes and not on every search. */
  const clearRelated = related.clear;

  /** Chips the user took off; they come back when the page changes. */
  const [removed, setRemoved] = useState<readonly string[]>([]);
  /** Material the agent brought up and the user kept, which is sent like any chip. */
  const [brought, setBrought] = useState<readonly WorkspaceAnswerSource[]>([]);

  const attached = items.filter((item) => !removed.includes(item.id));
  const mode = chatModeOf(composer.draft);
  const modeOption = MODES.find((option) => option.id === mode) ?? MODES[0];
  const material = [...contextSources(attached), ...brought];

  /**
   * What the agent is asked about: the material this page is offering.
   *
   * The first document with text in it, because that is the thing being read —
   * and every reference already in hand is excluded from the answer, since
   * "related" cannot mean "the thing you are looking at".
   */
  const subjectSources = attached.flatMap((item) => item.sources);
  const subject = subjectSources.find((source) => source.text.trim() !== '') ?? null;
  const subjectReferences = subjectSources.flatMap((source) =>
    source.reference === undefined || source.reference === '' ? [] : [source.reference],
  );

  /*
   * Brought material belongs to the page it was brought for: walking to another
   * page must not leave a note about the last one attached to the conversation
   * (`ADR-0026`).
   *
   * The dependencies are the page's material and the clearing function, and not
   * the finder's whole state: that object changes every time a search starts and
   * finishes, so watching it would throw away the answer as it arrived.
   */
  useEffect(() => {
    setBrought([]);
    clearRelated();
  }, [items, clearRelated]);

  return (
    <aside
      aria-label="对话"
      /*
       * A dock, not a second card (`docs/design-system.md` §2). The work card
       * is the only raised surface in the window; beside it the chat is a
       * column of the same plane, separated by a hairline, so opening it adds a
       * place to talk rather than a competing object.
       *
       * The shell gives it the window's height and the transcript is what
       * scrolls inside it, so the composer stays where the user last wrote.
       *
       * A column while there is room for one, a sheet when there is not
       * (`ADR-0123`): on a narrow window the chat covers the page it is talking
       * about rather than shrinking it to nothing, and its own close button is
       * the way back. It used not to be drawn below `md` at all, which left the
       * command's state on with nothing on screen to show for it.
       */
      className="fixed inset-0 z-40 flex w-full flex-col bg-bg-content lg:static lg:z-auto lg:h-auto lg:w-[var(--app-chat-width)] lg:shrink-0 lg:border-l lg:border-border-toolbar lg:bg-transparent"
    >
      <header className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
        <MessageCircle size={16} strokeWidth={1.6} className="shrink-0 text-text-secondary" />
        <h2 className="flex-1 text-h3-d font-semibold tracking-tight text-text-primary">对话</h2>
        {/*
          Which conversation this box writes into (`ADR-0040`). One file per
          conversation, so starting another one is an addition rather than a
          replacement — the mistake the single file made inevitable.
        */}
        <ConversationMenu conversations={answer.conversations} />
        <button
          type="button"
          aria-label="收起对话"
          onClick={chat.close}
          className="rounded-full p-1.5 text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <X size={16} />
        </button>
      </header>

      {/*
        What it can see. A chip is a promise: the label says what the material
        is, and removing it takes the material away (`ADR-0026`).
      */}
      <div className="flex flex-wrap gap-1.5 px-4 py-2.5" role="group" aria-label="对话可以读到的东西">
        {isLoading && <span className="text-label text-text-disabled">正在读这一页…</span>}
        {attached.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={`移除上下文：${item.label}`}
            onClick={() => setRemoved((current) => [...current, item.id])}
            title="点一下就不让它读这个"
            className="flex max-w-full items-center gap-1 rounded-full bg-bg-ui px-2.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary"
          >
            <span className="truncate">{item.label}</span>
            {item.size > 0 && <span className="shrink-0 tabular-nums opacity-70">{item.size} 字</span>}
            <X size={11} className="shrink-0 opacity-70" />
          </button>
        ))}
        {removed.length > 0 && (
          <button
            type="button"
            onClick={() => setRemoved([])}
            className="rounded-full px-2 py-0.5 text-label text-text-disabled transition-colors hover:text-text-primary"
          >
            恢复
          </button>
        )}
        {/*
          Material the agent brought up, as a chip like any other: it is sent only
          because the user kept it, and taking the chip away is how it stops being
          sent (`ADR-0026`).
        */}
        {brought.length > 0 && (
          <button
            type="button"
            aria-label={`移除上下文：相关材料（${brought.length} 份）`}
            onClick={() => setBrought([])}
            className="flex max-w-full items-center gap-1 rounded-full bg-brand-primary/15 px-2.5 py-0.5 text-label text-brand-primary transition-colors hover:text-text-primary"
          >
            <span className="truncate">相关材料（{brought.length} 份）</span>
            <X size={11} className="shrink-0 opacity-70" />
          </button>
        )}
        {/*
          Asking for related material is one click and never automatic: unattended
          intelligence has to be requested (`ADR-0038`), and the workspace search
          it starts with is the shortlist the agent chooses from.
        */}
        <button
          type="button"
          onClick={() => {
            if (subject !== null) {
              void related.find({
                title: subject.label,
                excerpt: subject.text,
                exclude: subjectReferences,
              });
            }
          }}
          disabled={related.isAsking || subject === null}
          className="flex items-center gap-1 rounded-full border border-border-default px-2.5 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40"
        >
          <Sparkles size={11} aria-hidden="true" />
          {related.isAsking ? '正在找…' : '找相关材料'}
        </button>
      </div>

      {/*
        What it found, offered rather than attached: a suggestion is only sent
        once the user keeps it.
      */}
      {related.items !== null && (
        <section aria-label="相关材料" className="border-b border-border-subtle px-4 pb-2.5">
          {related.isEmpty ? (
            <p role="status" className="text-label text-text-disabled">
              没找到别的相关材料。
            </p>
          ) : (
            <ul className="space-y-1.5">
              {related.items.map((item) => (
                <li key={item.source.reference ?? item.source.label} className="text-label">
                  <p className="text-text-primary">
                    {item.source.label}
                    {item.source.day === '' ? '' : ` · ${item.source.day}`}
                  </p>
                  {item.why !== '' && <p className="text-text-secondary">{item.why}</p>}
                  <div className="mt-0.5 flex items-center gap-2">
                    {/*
                      One helper decides where a document lives (`F-OE-005`,
                      `ADR-0025`): a link built here by string surgery would be a
                      second answer to the same question.
                    */}
                    {(() => {
                      const parsed =
                        item.source.reference === undefined
                          ? null
                          : parseReference(item.source.reference);
                      return parsed === null ? null : (
                        <Link
                          to={documentHref(parsed.kind, parsed.id)}
                          className="text-text-secondary underline decoration-dotted underline-offset-2 hover:text-text-primary"
                        >
                          打开
                        </Link>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => {
                        setBrought((current) =>
                          current.some((source) => source.reference === item.source.reference)
                            ? current
                            : [...current, item.source],
                        );
                      }}
                      className="text-brand-primary transition-colors hover:text-text-primary"
                    >
                      加进上下文
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div ref={transcript} className="min-h-0 flex-1 overflow-y-auto px-4">
        {/*
          A draft (`F-IA-009` US-IA-009.4): the one verb that writes something
          new out of the user's own material. A file appears only when the agent
          actually drafted one (`ADR-0026`, `ADR-0027`).
        */}
        {(draft.isDrafting || draft.outcome !== null) && (
          <section
            aria-label="起草"
            className="mt-3 rounded-card border border-border-subtle bg-bg-subtle p-3"
          >
            {draft.isDrafting && <p className="text-small text-text-disabled">正在起草…</p>}
            {draft.outcome?.kind === 'written' && (
              <p role="status" className="text-small text-text-secondary">
                已起草：
                <Link
                  to={`/notes/${encodeURIComponent(draft.outcome.slug)}`}
                  className="underline decoration-dotted underline-offset-2 hover:text-text-primary"
                >
                  {draft.outcome.title}
                </Link>
                {draft.outcome.sources > 0 && (
                  <span className="text-text-disabled">
                    ，引用 {draft.outcome.sources} 份材料
                  </span>
                )}
              </p>
            )}
            {draft.outcome?.kind === 'explained' && (
              <p className="whitespace-pre-wrap text-small text-text-secondary">
                {draft.outcome.text}
              </p>
            )}
          </section>
        )}

        {/*
          A change request (`F-IA-009` US-IA-009.4): the pass over the document
          that is on screen, reviewed change by change with `F-IA-007`'s own
          review — nothing is written until the user takes it.
        */}
        {(revise.edit.isAsking || revise.edit.segments.length > 0 || revise.edit.note !== null) && (
          <section
            aria-label="改动"
            className="mt-3 rounded-card border border-border-subtle bg-bg-subtle p-3"
          >
            <header className="flex items-center justify-between gap-2">
              <h3 className="text-h3-d font-semibold tracking-tight text-text-primary">改动</h3>
              <button
                type="button"
                onClick={revise.edit.reset}
                className="rounded-full px-2 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                放弃
              </button>
            </header>
            {revise.edit.isAsking && <p className="mt-2 text-small text-text-disabled">正在改…</p>}
            <DocumentEditReview edit={revise.edit} />
          </section>
        )}

        {answer.turns.length > 0 ? (
          <>
            <WorkspaceAnswerCard
              turns={answer.turns}
              isAsking={answer.isAsking}
              onFollowUp={(question) => {
                void answer.followUp(question);
              }}
              /*
               * An answer can become an output without leaving the page: the
               * exchange and its sources are written as a new note, which opens
               * as a draft (`ADR-0026`, `ADR-0027`).
               */
              onSave={() => {
                void saver.save(answer.turns);
              }}
              // …or into the note the subject already lives in (`F-IA-003`).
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
          </>
        ) : (
          <p className="py-3 text-small text-text-disabled">
            问点什么，它只看上面列出的材料；没有问题可答时会先在你的工作区里检索，并把用到的都列出来。
          </p>
        )}
      </div>

      <div className="border-t border-border-subtle px-4 py-3">
        {/*
          One box, three verbs (`ADR-0286`). The tabs write the same prefixes the
          box has always read, so there is no second way to ask for a change —
          the prefix is just visible now, and a person who has never read the
          placeholder can see what the box is about to do.
        */}
        <div role="tablist" aria-label="对话动作" className="mb-2 flex items-center gap-1">
          {MODES.map((option) => {
            const selected = mode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  composer.setDraft(withChatMode(composer.draft, option.id));
                  box.current?.focus();
                }}
                className={`h-6 rounded-full px-2.5 text-label transition-colors ${
                  selected
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {composer.notice !== '' && (
          <p role="status" className="mb-2 text-label text-text-secondary">
            {composer.notice}
          </p>
        )}
        <div data-field className="flex items-end gap-2 rounded-card bg-bg-ui px-3 py-2">
          <textarea
            ref={box}
            value={composer.draft}
            onChange={(event) => composer.setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (isImeComposing(event)) {
                return;
              }
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void composer.send(material);
              }
            }}
            rows={2}
            aria-label="对工作区说话"
            placeholder={modeOption.placeholder}
            className="max-h-40 w-full resize-none bg-transparent text-small text-text-primary outline-none placeholder:text-text-disabled"
          />
          <button
            type="button"
            aria-label="发送"
            onClick={() => {
              void composer.send(material);
            }}
            className="shrink-0 rounded-full p-1.5 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
          >
            <Send size={16} />
          </button>
        </div>
        <p className="mt-1.5 text-label text-text-disabled">
          {modeOption.hint} · Enter 发送，Shift+Enter 换行
        </p>
      </div>

      {/*
        Which note the exchange belongs in (`F-IA-003`). The picker is the same
        one the journal's search box uses, so "追加到文稿" means one thing.
      */}
      <AppendToNoteDialog
        open={saver.isPicking}
        onClose={saver.cancelAppend}
        onSelect={(slug, title) => {
          void saver.appendTo(slug, title, answer.turns);
        }}
      />
    </aside>
  );
};

export default ChatPanel;
