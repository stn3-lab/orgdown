import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import Modal from '@/shared/components/Modal';
import type {
  SavedQuery,
  SavedQueryGroup,
  SavedQuerySort,
} from '@/shared/lib/settings/workspace-settings';
import { isImeComposing } from '@/shared/lib/dom/ime';

/**
 * The orders a view can be kept in, and how each one is said.
 *
 * `document` is the order the files came in — what an ad-hoc search shows — and
 * it is a choice rather than an absence so that a view saved before this field
 * existed can be edited back to it.
 */
const SORTS: readonly { readonly value: SavedQuerySort; readonly label: string; readonly hint: string }[] = [
  { value: 'document', label: '默认顺序', hint: '文件自己的顺序：越新的桶越靠前' },
  { value: 'oldest', label: '旧的在前', hint: '按日期与时间从早到晚——给「还没处理」这类视图' },
  { value: 'title', label: '按标题', hint: '按条目第一行与文稿标题' },
];

/** The section sizes a view can be kept in. */
const GROUPS: readonly { readonly value: SavedQueryGroup; readonly label: string }[] = [
  { value: 'day', label: '按天' },
  { value: 'month', label: '按月' },
];

interface SaveQueryDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** The query being named, as it stands in the search box. */
  readonly query: string;
  /**
   * The view this query already is, when it is one.
   *
   * Saving again under the same name replaces it, so the dialog opens with that
   * name in the field rather than asking the user to invent a new one.
   */
  readonly existing: SavedQuery | null;
  /** Keeps the query under a name. */
  readonly onSave: (name: string, sort: SavedQuerySort, group: SavedQueryGroup) => void;
  /** Dismisses the dialog without saving. */
  readonly onClose: () => void;
}

/**
 * Names a query so the rail can keep it (`F-OE-014` US14.9).
 *
 * The query and its name, plus the two things that decide how its answers are
 * **read** (`ADR-0117`): the order, and how much of the calendar one section
 * holds. Everything else — an icon, a colour, a count — would be a second place
 * to describe the same search.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const SaveQueryDialog = ({
  open,
  query,
  existing,
  onSave,
  onClose,
}: SaveQueryDialogProps) => {
  const [name, setName] = useState('');
  const [sort, setSort] = useState<SavedQuerySort>('document');
  const [group, setGroup] = useState<SavedQueryGroup>('day');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(existing?.name ?? '');
      setSort(existing?.sort ?? 'document');
      setGroup(existing?.group ?? 'day');
      inputRef.current?.focus();
    }
  }, [open, existing]);

  const submit = (): void => {
    if (name.trim() === '') {
      return;
    }
    onSave(name.trim(), sort, group);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (isImeComposing(event)) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  };

  return (
    <Modal open={open} title="保存为视图" onClose={onClose}>
      <h2 className="text-h3-d font-semibold text-text-primary">把这个查询留下来</h2>
      <p className="mt-1 text-small text-text-secondary">
        视图会出现在侧栏，点一下就按这个查询重新翻一遍工作区。
      </p>

      <p className="mt-4 rounded-control bg-bg-ui px-3 py-2 font-mono text-label text-text-secondary">
        {query}
      </p>

      <input
        ref={inputRef}
        value={name}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="视图名称"
        placeholder="例如：待整理"
        className="mt-4 w-full rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
      />

      {/*
        How the answers are read, which is part of the question (`ADR-0117`): a
        view built for clearing a backlog wants the oldest first, and one built to
        be browsed wants its titles. The default is what a search shows, so a view
        that says nothing keeps behaving exactly as it did.
      */}
      <fieldset className="mt-4">
        <legend className="text-label font-medium text-text-secondary">结果顺序</legend>
        <div role="group" aria-label="结果顺序" className="mt-1.5 flex flex-wrap gap-1.5">
          {SORTS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={sort === option.value}
              title={option.hint}
              onClick={() => setSort(option.value)}
              className={`rounded-full px-3 py-1 text-small transition-colors ${
                sort === option.value
                  ? 'bg-brand-primary text-white'
                  : 'bg-bg-ui text-text-secondary hover:text-text-primary'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-3">
        <legend className="text-label font-medium text-text-secondary">分区</legend>
        <div role="group" aria-label="分区" className="mt-1.5 flex flex-wrap gap-1.5">
          {GROUPS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={group === option.value}
              onClick={() => setGroup(option.value)}
              className={`rounded-full px-3 py-1 text-small transition-colors ${
                group === option.value
                  ? 'bg-brand-primary text-white'
                  : 'bg-bg-ui text-text-secondary hover:text-text-primary'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] border border-border-default px-4 text-ui font-medium text-text-primary"
        >
          取消
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={name.trim() === ''}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          {existing === null ? '保存视图' : '替换视图'}
        </button>
      </div>
    </Modal>
  );
};

export default SaveQueryDialog;
