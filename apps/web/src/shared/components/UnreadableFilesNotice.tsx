import { unreadableSentence, type UnreadableFolder } from '@/shared/lib/workspace/unreadable-files';

interface UnreadableFilesNoticeProps {
  /** Which view is speaking — the journal's or the notes'. */
  readonly folder: UnreadableFolder;
  /** Files that view cannot read. */
  readonly files: readonly string[];
}

/**
 * Says which files in a managed folder no view will show (`ADR-0188`).
 *
 * Rendered where the reader would look for that text — the end of the timeline,
 * the end of the note list — and **not** as a dismissible notice: the file is
 * still there after somebody closes a box, so a box that disappears would be
 * the same silence in a louder costume. It goes away when the file does the
 * only two things that change the fact: becomes readable, or leaves.
 *
 * @param props - Component props.
 * @returns The line, or nothing when every file is readable.
 */
const UnreadableFilesNotice = ({ folder, files }: UnreadableFilesNoticeProps) => {
  const sentence = unreadableSentence(folder, files);

  return sentence === null ? null : (
    <p
      role="status"
      className="mt-8 rounded-card border border-border-subtle bg-bg-subtle px-4 py-3 text-small text-text-secondary"
    >
      {sentence}
    </p>
  );
};

export default UnreadableFilesNotice;
