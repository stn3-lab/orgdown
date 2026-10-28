import { useMemo, useState } from 'react';
import { useRequest } from 'ahooks';
import { foldForMatch } from '@orgdown/orgdown-index';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';
import Modal from '@/shared/components/Modal';

interface AppendToNoteDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Dismisses it. */
  readonly onClose: () => void;
  /** Called with the note the answer should be added to. */
  readonly onSelect: (slug: string, title: string) => void;
}

/**
 * Picking the note an answer belongs in (`F-IA-003`).
 *
 * Keeping an answer has two shapes — a new note for a new subject, or a section
 * of the note that subject already has — and this is the second one. The list is
 * read when the dialog opens, because a note that was created a minute ago
 * should be in it.
 *
 * @param props - Component props.
 * @returns The rendered dialog, or nothing when closed.
 */
const AppendToNoteDialog = ({ open, onClose, onSelect }: AppendToNoteDialogProps) => {
  const repository = useNoteRepository();
  const [query, setQuery] = useState('');
  const notes = useRequest(async () => repository.list(), { ready: open });

  const matches = useMemo(() => {
    // Folded, like the quick switcher and the tag picker (`ADR-0171`, `ADR-0179`).
    const needle = foldForMatch(query);
    const all = notes.data ?? [];
    return needle === ''
      ? all
      : all.filter((note) => foldForMatch(note.title).includes(needle));
  }, [notes.data, query]);

  return (
    <Modal open={open} title="追加到文稿" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">追加到文稿</h2>
      <p className="mt-1 text-small text-text-secondary">
        这段回答会作为<strong className="font-medium">一节</strong>加在文稿末尾，
        文稿原有的内容一个字都不动。
      </p>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="搜索文稿"
        placeholder="按标题筛选…"
        className="mt-4 w-full rounded-control bg-bg-ui px-3 py-2 text-small text-text-primary outline-none placeholder:text-text-disabled"
      />

      {notes.data !== undefined && matches.length === 0 && (
        <p className="mt-4 text-small text-text-disabled">
          没有匹配的文稿。换一个词，或者先「存成文稿」。
        </p>
      )}

      <ul className="mt-2 max-h-[50vh] overflow-y-auto">
        {matches.map((note) => (
          <li key={note.slug}>
            <button
              type="button"
              onClick={() => onSelect(note.slug, note.title)}
              className="flex w-full items-baseline gap-3 rounded-control px-3 py-1.5 text-left text-small text-text-primary transition-colors hover:bg-bg-ui"
            >
              <span className="min-w-0 flex-1 truncate">{note.title}</span>
              <span className="shrink-0 text-label text-text-disabled">{note.slug}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
        >
          取消
        </button>
      </div>
    </Modal>
  );
};

export default AppendToNoteDialog;
