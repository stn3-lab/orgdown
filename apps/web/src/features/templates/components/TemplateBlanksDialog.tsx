import { useState } from 'react';
import type { TemplateBlank } from '@orgdown/orgdown-core';
import Modal from '@/shared/components/Modal';

interface TemplateBlanksDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** What the template asks for, in the order it asks. */
  readonly blanks: readonly TemplateBlank[];
  /** What the button that accepts the answers says. */
  readonly submitLabel?: string | undefined;
  /** Uses the template with these answers, in the blanks' own order. */
  readonly onUse: (answers: readonly string[]) => void;
  /** Gives up: nothing is inserted, and nothing is created. */
  readonly onCancel: () => void;
}

/**
 * The questions a template asks (`F-OE-011`, `ADR-0195`).
 *
 * One screen rather than one prompt after another, because Org asks **per
 * occurrence** (measured: a question written twice is asked twice) and a
 * template that names the same thing in two places would otherwise be two
 * interruptions. The fields are in the order the questions appear, so the form
 * reads like the template.
 *
 * A field starts at the default the template wrote, which is what Org's reader
 * hands back for an empty answer: typing over it is how a default is changed,
 * and leaving it is how it is taken.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const TemplateBlanksDialog = ({
  open,
  blanks,
  submitLabel = '插入',
  onUse,
  onCancel,
}: TemplateBlanksDialogProps) => {
  /*
   * Keyed by the blank's index: a template with the same question twice has two
   * answers, and a map keyed by the question would merge them.
   */
  const [answers, setAnswers] = useState<Readonly<Record<number, string>>>({});

  const answerOf = (blank: TemplateBlank): string => answers[blank.index] ?? blank.default ?? '';
  const setAnswer = (blank: TemplateBlank, value: string): void =>
    setAnswers((current) => ({ ...current, [blank.index]: value }));

  return (
    <Modal open={open} title="模板的空白" onClose={onCancel}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onUse(blanks.map(answerOf));
        }}
      >
        <p className="text-small text-text-secondary">
          这个模板会问几件事。填好之后它会变成一段普通文字——模板不会被记住，改它也不会改到模板本身。
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {blanks.map((blank) => (
            <label key={blank.index} className="flex flex-col gap-1">
              <span className="text-label text-text-secondary">{blank.question}</span>
              <input
                // eslint-disable-next-line jsx-a11y/no-autofocus -- the first thing a form wants is the first answer.
                autoFocus={blank.index === 0}
                aria-label={blank.question}
                value={answerOf(blank)}
                onChange={(event) => setAnswer(blank, event.target.value)}
                /*
                 * Org's completion list, offered rather than enforced
                 * (`ADR-0247`): the reader may pick from it or write something
                 * of their own, which is what `require-match` nil means.
                 */
                list={blank.options.length > 0 ? `blank-${String(blank.index)}` : undefined}
                className="rounded-control border border-border-default bg-transparent px-3 py-2 text-body text-text-primary outline-none"
              />
              {blank.options.length > 0 && (
                <datalist id={`blank-${String(blank.index)}`}>
                  {blank.options.map((option) => (
                    <option key={option} value={option} />
                  ))}
                </datalist>
              )}
              {blank.default !== null && (
                <span className="text-label text-text-disabled">
                  不填就用「{blank.default}」。
                </span>
              )}
              {blank.options.length > 0 && (
                <span className="text-label text-text-disabled">
                  模板给的候选：{blank.options.join('、')}——也可以写别的。
                </span>
              )}
            </label>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-control px-3 py-1.5 text-small text-text-secondary hover:bg-bg-ui hover:text-text-primary"
          >
            取消
          </button>
          <button
            type="submit"
            className="rounded-control bg-brand-primary px-3 py-1.5 text-small font-medium text-white"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default TemplateBlanksDialog;
