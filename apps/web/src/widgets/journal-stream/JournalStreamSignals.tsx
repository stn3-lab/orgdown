import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type { AppliedRules } from '@/features/tag-rules/model/tag-rules';

/** One record with an application-owned observation to show. */
export interface JournalStreamSignal {
  readonly ref: JournalEntryRef;
  readonly suggestedTags: readonly string[];
  readonly rule: AppliedRules | undefined;
}

interface JournalStreamSignalsProps {
  /** Suggestions and rule notes for the records currently on screen. */
  readonly signals: readonly JournalStreamSignal[];
  /** Adds an accepted tag to a record and removes it from the suggestions. */
  readonly onAcceptTag: (ref: JournalEntryRef, tag: string) => void;
}

/**
 * A compact shelf for suggestions that belong beside the writing surface.
 *
 * The signals stay outside the CodeMirror document: inserting block widgets into
 * the journal would compete with its own folding and height map. A single
 * indicator keeps the reading surface quiet and opens an inspectable list only
 * when the writer asks for it.
 *
 * @param props - Signals and the action that accepts a tag.
 * @returns The signal shelf, or `null` when there is nothing to say.
 */
const JournalStreamSignals = ({
  signals,
  onAcceptTag,
}: JournalStreamSignalsProps) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (signals.length === 0) {
      setIsOpen(false);
    }
  }, [signals.length]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  if (signals.length === 0) {
    return null;
  }

  return (
    <div
      data-journal-signals
      className="pointer-events-none absolute right-4 top-3 z-10 flex max-w-[min(24rem,calc(100%-2rem))] flex-col items-end gap-2"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={`随记提示 ${signals.length}`}
        onClick={() => setIsOpen((open) => !open)}
        className="pointer-events-auto inline-flex h-7 items-center gap-1.5 rounded-full border border-border-subtle bg-bg-subtle/90 px-2.5 text-label text-text-secondary shadow-floating backdrop-blur-md transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
      >
        <Sparkles size={12} strokeWidth={1.7} aria-hidden="true" />
        {signals.length}
      </button>

      {isOpen && (
        <section
          role="dialog"
          aria-label="随记提示"
          className="pointer-events-auto max-h-[min(24rem,55vh)] w-[22rem] overflow-y-auto rounded-card border border-border-subtle bg-bg-subtle/95 p-2 shadow-overlay backdrop-blur-xl"
        >
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-label text-text-disabled">提示</span>
            <button
              type="button"
              aria-label="关闭随记提示"
              onClick={() => setIsOpen(false)}
              className="rounded-full p-1 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
            >
              <X size={13} />
            </button>
          </div>

          <div className="space-y-1">
            {signals.map((signal) => {
              const headline =
                signal.ref.entry.content.split('\n')[0]?.trim() || '未命名记录';
              return (
                <div
                  key={signal.ref.entry.id}
                  data-journal-signal-entry={signal.ref.entry.id}
                  className="rounded-control px-2 py-1.5 hover:bg-bg-ui-hover"
                >
                  <p className="truncate text-label text-text-disabled">
                    {headline}
                  </p>
                  {signal.rule !== undefined && (
                    <p
                      data-rule-tags={signal.rule.rules.join(',')}
                      className="mt-1 text-label text-text-disabled"
                    >
                      规则「{signal.rule.rules.join('」「')}」加了{' '}
                      {signal.rule.tags.map((tag) => `#${tag}`).join('、')}
                    </p>
                  )}
                  {signal.suggestedTags.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-label text-text-disabled">建议</span>
                      {signal.suggestedTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => onAcceptTag(signal.ref, tag)}
                          className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export default JournalStreamSignals;
