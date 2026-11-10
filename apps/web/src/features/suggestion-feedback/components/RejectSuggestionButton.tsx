import type { SuggestionKey } from '../model/feedback';
import type { SuggestionFeedback } from '../hooks/use-suggestion-feedback';

interface RejectSuggestionButtonProps {
  /** The surface that made the suggestion. */
  readonly surface: SuggestionKey['surface'];
  /** The document the suggestion is about, or `''` for a workspace-wide list. */
  readonly target: string;
  /** The suggestion itself. */
  readonly subject: string;
  /** What the row says, so the undo line can name it once it is gone. */
  readonly label: string;
  /** The verdict list this button writes to. */
  readonly feedback: SuggestionFeedback;
}

/**
 * "Not relevant", on one suggestion (`F-IA-005` AC7, `ADR-0074`).
 *
 * Quiet, and the only verdict a suggestion needs a button for: the positive one
 * is the user acting on it, which the files already record — a citation, a
 * section, a tag. What this says is remembered per surface, per place and per
 * subject, so "no" in one note does not silence a document in another.
 *
 * @param props - Component props.
 * @returns The rendered button.
 */
const RejectSuggestionButton = ({
  surface,
  target,
  subject,
  label,
  feedback,
}: RejectSuggestionButtonProps) => (
  <button
    type="button"
    aria-label={`标为不相关：${label}`}
    onClick={() => {
      feedback.reject({ surface, target, subject }, label);
    }}
    className="shrink-0 rounded-control px-2 py-1 text-label text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
  >
    不相关
  </button>
);

export default RejectSuggestionButton;
