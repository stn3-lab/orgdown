import type { DocumentEdit } from '../use-document-edit';

interface DocumentEditReviewProps {
  /** The pass over the document. */
  readonly edit: DocumentEdit;
}

/**
 * What an agent pass would change, one stretch at a time (`F-IA-007`).
 *
 * The review is the feature: a whole rewritten document is not something a
 * person agrees to in one click, so the changes are listed where they are and
 * the ones not wanted are turned off. Nothing is written until "应用选中的改动".
 *
 * Split out of the Agent-mode panel so the chat can show the same review
 * (`F-IA-009` US-IA-009.4): one implementation of "让 agent 改一遍", whichever
 * box the instruction was typed into.
 *
 * @param props - Component props.
 * @returns The rendered review, or nothing when there is no proposal.
 */
const DocumentEditReview = ({ edit }: DocumentEditReviewProps) => {
  /*
   * Numbered among the changes, not among all the segments: a user counting
   * "the second one" is counting what they can see, and the unchanged stretches
   * are not numbered at all.
   */
  const changes = edit.segments.filter(
    (segment): segment is Extract<typeof segment, { kind: 'change' }> =>
      segment.kind === 'change',
  );

  /*
   * An agent that explained instead of proposing has nothing to apply, and its
   * explanation is exactly what the user needs to read — so the review exists
   * whenever there is anything to say, not only when something would change.
   */
  const hasProposal = edit.segments.length > 0;
  if (!hasProposal && (edit.note === null || edit.note === '')) {
    return null;
  }

  return (
    <>
      {edit.note !== null && edit.note !== '' && (
        <p className="mt-3 whitespace-pre-wrap text-small text-text-secondary">{edit.note}</p>
      )}

      {edit.agent !== null && edit.agent !== '' && (
        <p className="mt-2 text-label text-text-disabled">由 {edit.agent} 完成</p>
      )}

      {hasProposal && (
        <p className="mt-4 text-label text-text-secondary">
          {changes.length === 0 ? '这一遍没有改动。' : `要改 ${changes.length} 处：`}
        </p>
      )}
      {hasProposal && (
        <ul className="mt-2 space-y-2">
        {changes.map((change, index) => (
          <li key={change.id} className="rounded-control border border-border-subtle">
            <label className="flex items-start gap-2 px-3 py-2 text-small">
              <input
                type="checkbox"
                aria-label={`采纳第 ${index + 1} 处改动`}
                checked={edit.accepted.has(change.id)}
                onChange={() => edit.toggle(change.id)}
                className="mt-0.5 h-3.5 w-3.5 accent-brand-primary"
              />
              <span className="min-w-0 flex-1 space-y-1">
                {change.before.map((line, lineIndex) => (
                  <span
                    key={`before-${lineIndex}`}
                    className="block whitespace-pre-wrap break-words text-text-disabled line-through"
                  >
                    {line === '' ? '\u00A0' : line}
                  </span>
                ))}
                {change.after.map((line, lineIndex) => (
                  <span
                    key={`after-${lineIndex}`}
                    className="block whitespace-pre-wrap break-words text-text-primary"
                  >
                    {line === '' ? '\u00A0' : line}
                  </span>
                ))}
              </span>
            </label>
          </li>
        ))}
        </ul>
      )}

      {hasProposal && (
        <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={edit.acceptAll}
          className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-primary"
        >
          全选
        </button>
        <button
          type="button"
          disabled={!edit.isPending}
          onClick={edit.apply}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent disabled:opacity-50"
        >
          应用选中的改动
        </button>
        </div>
      )}
    </>
  );
};

export default DocumentEditReview;
