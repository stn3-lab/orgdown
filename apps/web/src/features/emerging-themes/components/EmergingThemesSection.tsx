import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { tagNameFrom } from '@orgdown/orgdown-core';
import type { ReferenceKind } from '@orgdown/orgdown-core';
import { formatCardDay, formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import RejectSuggestionButton from '@/features/suggestion-feedback/components/RejectSuggestionButton';
import RejectedNotice from '@/features/suggestion-feedback/components/RejectedNotice';
import type { SuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import { excerptAround } from '../model/emerging';
import type { EmergingThemes, ThemeItem } from '../hooks/use-emerging-themes';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

/** What one card hands back when the user says yes. */
export interface ThemeDecision {
  /** The tag name to write, already normalised. */
  readonly name: string;
  /** The documents to mark, in the order they were shown. */
  readonly documents: readonly { readonly kind: ReferenceKind; readonly id: string }[];
}

interface EmergingThemesSectionProps {
  /** The list, and the action that asks what it might be called. */
  readonly themes: EmergingThemes;
  /**
   * Writes the tag the user accepted.
   *
   * @param decision - What to write, and onto which documents.
   * @returns How many files changed, so the card can say what happened.
   */
  readonly onApply: (decision: ThemeDecision) => Promise<number>;
  /** The verdicts the user has given, and the way to give one (`ADR-0074`). */
  readonly feedback: SuggestionFeedback;
}

/** How many documents one card lists before it summarises the rest. */
const MEMBERS_SHOWN = 6;

/**
 * What somebody has been writing about without naming it (`F-IA-005` US2).
 *
 * Two halves, shown in that order. First the **count**: a word that several
 * different documents in the last month use, that is not already a tag — with
 * the documents themselves as the evidence, because a word count is not a
 * claim about meaning. Then, on request, a **name**: the user's own agent reads
 * the evidence and says what it thinks the thing is called.
 *
 * The name is editable, and nothing is written until the button is pressed
 * (`ADR-0071`): the write is a batch tag — one undoable edit — and it lands on
 * the documents that are still ticked, so "not that one" is a checkbox rather
 * than a second feature.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const EmergingThemesSection = ({ themes, onApply, feedback }: EmergingThemesSectionProps) => {
  /* Zero means this workspace does not want this kind (`F-IA-005` AC32). */
  if (useInsightLimit('themes') === 0) {
    return null;
  }

  return (
  <section
    aria-label="还没有名字的主题"
    data-content-surface="themes"
    className={`${PAGE_SECTION_CLASS} mt-8`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
          <Sparkles size={14} />
          还没有名字的主题
        </h2>
        <p className="mt-1 text-label text-text-disabled">
          数出来的：最近一个月里，几篇不同记录反复提到的词。给它起个名字，就成了一套标签。
        </p>
      </div>
      <button
        type="button"
        disabled={themes.isAsking || themes.isEmpty}
        onClick={() => {
          void themes.ask();
        }}
        className={`${PAGE_ACTION_CLASS} shrink-0`}
      >
        {themes.isAsking ? '正在读…' : themes.isPicked ? '再想一次' : '让 agent 起个名字'}
      </button>
    </div>

    {themes.error !== null && (
      <p role="alert" className="mt-2 text-small text-functional-error">
        {themes.error}
      </p>
    )}

    {themes.isPicked && !themes.isEmpty && (
      <p className="mt-2 text-label text-text-disabled">
        {themes.agent === null || themes.agent === ''
          ? `看出 ${themes.items.length} 个`
          : `由 ${themes.agent} 看出 ${themes.items.length} 个`}
        {/*
          A naming is dated (`ADR-0166`, `ADR-0174`): it outlives the page now,
          and "you keep circling this" said a month ago is a different claim from
          the same sentence said this morning.
        */}
        {themes.namedAt === null
          ? ''
          : ` · ${formatJournalDay(toLocalDay(new Date(themes.namedAt)))} 起的名字`}
      </p>
    )}

    {themes.isEmpty ? (
      <p className="mt-3 text-small text-text-secondary">
        {themes.isPicked
          ? '它看了一圈，觉得这些词还凑不成一件事。'
          : feedback.last?.key.surface === 'emerging-themes'
            ? '标过不相关的词不会再出现。'
            : '最近一个月没有反复出现的词：写下的东西还各说各的。'}
      </p>
    ) : (
      <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
        {themes.items.map((item) => (
          <ThemeCard
            /*
             * Keyed by the suggestion as well as the word: asking again may
             * produce a different name, and a card that kept the old one in its
             * input would be showing a name nobody suggested.
             */
            key={`${item.theme.term}:${item.proposal?.name ?? ''}`}
            item={item}
            onApply={onApply}
            feedback={feedback}
          />
        ))}
      </ul>
    )}
    <RejectedNotice surface="emerging-themes" feedback={feedback} />
  </section>
  );
};

/** One word: its evidence, and — once there is one — its name. */
const ThemeCard = ({
  item,
  onApply,
  feedback,
}: {
  readonly item: ThemeItem;
  readonly onApply: (decision: ThemeDecision) => Promise<number>;
  readonly feedback: SuggestionFeedback;
}) => {
  const [draft, setDraft] = useState(item.proposal?.name ?? '');
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [applied, setApplied] = useState<{ readonly name: string; readonly files: number } | null>(
    null,
  );

  const name = tagNameFrom(draft);
  const members = item.theme.documents.filter((document) => !skipped.has(document.key));
  const shown = members.slice(0, MEMBERS_SHOWN);

  const toggle = (key: string): void => {
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <li className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-4`}>
      <p className="text-small text-text-primary">
        你反复写到「{item.theme.term}」，{item.theme.documents.length} 篇记录里都有它
      </p>
      {item.proposal !== null && (
        <p className="mt-1 text-label text-text-secondary">{item.proposal.why}</p>
      )}

      <ul className="mt-2 space-y-1">
        {shown.map((document) => (
          <li key={document.key} className="flex items-start gap-2">
            {item.proposal !== null && (
              <input
                type="checkbox"
                checked={!skipped.has(document.key)}
                onChange={() => {
                  toggle(document.key);
                }}
                aria-label={`给「${document.title}」打标签`}
                className="mt-1 h-4 w-4 shrink-0"
              />
            )}
            <span className="min-w-0">
              <span className="block truncate text-label text-text-secondary">
                {document.title}
              </span>
              <span className="block truncate text-label text-text-disabled">
                {/*
                  The words around this card's own word, with the markup off:
                  evidence that does not contain what it is evidence *for*
                  would ask the reader to take the count on faith.

                  The day is spoken, not spelled (`§9`): `9月17日`, not the
                  `2026-09-17` the file is named with — a note has no day at
                  all, and then the excerpt simply stands on its own.
                */}
                {document.day === ''
                  ? excerptAround(item.theme.term, document.text)
                  : `${formatCardDay(document.day)} · ${excerptAround(item.theme.term, document.text)}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {members.length > shown.length && (
        <p className="mt-1 text-label text-text-disabled">
          还有 {members.length - shown.length} 篇没列出，也会一起打上标签。
        </p>
      )}

      {item.proposal === null ? (
        <div className="mt-2 flex items-center gap-2">
          <p className="text-label text-text-disabled">
            它还没有名字——上面这些是数出来的证据。
          </p>
          {/*
            Before the agent is asked as well: "this word is noise" is a verdict
            about the count, and it should not cost a model call to give it.
          */}
          <RejectSuggestionButton
            surface="emerging-themes"
            target=""
            subject={item.theme.term}
            label={item.theme.term}
            feedback={feedback}
          />
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <input
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            aria-label={`「${item.theme.term}」的标签名`}
            className="min-w-0 flex-1 border-b border-border-toolbar bg-transparent px-1 py-1 text-small text-text-primary outline-none focus:border-brand-primary"
          />
          <RejectSuggestionButton
            surface="emerging-themes"
            target=""
            subject={item.theme.term}
            label={item.theme.term}
            feedback={feedback}
          />
          <button
            type="button"
            disabled={name === '' || members.length === 0}
            onClick={() => {
              void onApply({
                name,
                documents: members.map((document) => ({
                  kind: document.kind,
                  id: document.id,
                })),
              }).then((files) => setApplied({ name, files }));
            }}
            className={`${PAGE_ACTION_CLASS} shrink-0`}
          >
            打上标签
          </button>
        </div>
      )}

      {applied !== null && (
        /*
         * Said where the button was pressed, because that is where the user is
         * looking — and with the undo claim, because this was one batch edit.
         */
        <p role="status" className="mt-1 text-label text-text-disabled">
          {applied.files === 0
            ? `没有写成：#${applied.name} 没找到一条还在原处的记录。`
            : `已给 ${item.theme.documents.length - skipped.size} 条记录打上 #${applied.name}（可一次撤销）。`}
        </p>
      )}
    </li>
  );
};

export default EmergingThemesSection;
