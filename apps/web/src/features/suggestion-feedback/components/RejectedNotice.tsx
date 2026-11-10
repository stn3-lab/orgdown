import type { SuggestionKey } from '../model/feedback';
import type { SuggestionFeedback } from '../hooks/use-suggestion-feedback';

interface RejectedNoticeProps {
  /** The surface this notice belongs to. */
  readonly surface: SuggestionKey['surface'];
  /** The verdict list, and the way back. */
  readonly feedback: SuggestionFeedback;
}

/**
 * What happened after a suggestion was said no to (`ADR-0074`).
 *
 * A row that disappears without a word is a row the user cannot tell from a
 * bug, and a verdict nobody can take back is a trap — so the section that lost
 * a row says which one, and offers the way back while the session remembers it.
 * The verdict itself is in `.orgdown/ai/feedback.json`, where it can be read,
 * edited or deleted like every other aid this application keeps (`ADR-0009`).
 *
 * @param props - Component props.
 * @returns The rendered notice, or `null` when this surface has said nothing.
 */
const RejectedNotice = ({ surface, feedback }: RejectedNoticeProps) =>
  feedback.last === null || feedback.last.key.surface !== surface ? null : (
    <p role="status" className="mt-2 text-label text-text-disabled">
      「{feedback.last.label}」不会再出现在这里。
      <button
        type="button"
        onClick={() => {
          feedback.undo();
        }}
        className="ml-2 rounded-control px-1.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
      >
        撤销
      </button>
    </p>
  );

export default RejectedNotice;
