import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { useRequest } from 'ahooks';
import Modal from '@/shared/components/Modal';
import { parseRuleTagInput } from '../model/tag-rules';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface TagRuleDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** The rule being edited, or `null` when this is a new one. */
  readonly existing: TagRule | null;
  /**
   * How many documents the query finds right now.
   *
   * Handed in rather than reached for, because the repository is the caller's
   * business: this dialog is a form, and a form that also knew how to read a
   * workspace would be one more thing to keep in step.
   */
  readonly countMatches: (query: string) => Promise<number>;
  /** Keeps the rule. Whether it runs is the list's business, not this form's. */
  readonly onSave: (rule: Omit<TagRule, 'enabled'>) => void;
  /** Dismisses the dialog without saving. */
  readonly onClose: () => void;
}

/**
 * Describes one automatic tagging rule (`F-IA-002` US-IA-002.4).
 *
 * Three fields, because a rule has three parts: what it is called, when it
 * applies, and what it adds. The condition is the query language the search box
 * already speaks — so a rule can be written by searching for the thing first and
 * pasting what worked — and the line under the field says how many documents
 * that query finds today, which is also how the user learns that a rule does not
 * reach backwards.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const TagRuleDialog = ({
  open,
  existing,
  countMatches,
  onSave,
  onClose,
}: TagRuleDialogProps) => {
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(existing?.name ?? '');
      setQuery(existing?.query ?? '');
      setTags((existing?.add ?? []).map((tag) => `#${tag}`).join(' '));
      inputRef.current?.focus();
    }
  }, [open, existing]);

  /*
   * A count, debounced, for a query that is still being typed: asking the
   * workspace once per keystroke would be work nobody asked for, and a number
   * that flickered on every character would be unreadable anyway.
   */
  const found = useRequest(
    async () => {
      const text = query.trim();
      return text === '' ? 0 : countMatches(text);
    },
    { debounceWait: 400, refreshDeps: [query] },
  );

  const chosen = parseRuleTagInput(tags);
  const ready = name.trim() !== '' && query.trim() !== '' && chosen.length > 0;

  const submit = (): void => {
    if (!ready) {
      return;
    }
    onSave({ name: name.trim(), query: query.trim(), add: chosen });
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
    <Modal open={open} title={existing === null ? '添加规则' : '编辑规则'} onClose={onClose}>
      <h2 className="text-h3-d font-semibold text-text-primary">
        {existing === null ? '写一条规则' : '改这条规则'}
      </h2>
      <p className="mt-1 text-small text-text-secondary">
        条件符合的记录，<strong className="font-semibold">之后</strong>
        每记下一条，就自己带上这些标签；已经写下的那些不会被动，想整理就用规则行上的
        「整理已有的…」——那里会先把计划摆出来。查询语法和搜索框一样。
      </p>

      <label className="mt-4 block text-label font-medium text-text-secondary" htmlFor="rule-name">
        名称
      </label>
      <input
        id="rule-name"
        ref={inputRef}
        value={name}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="例如：会议跟进"
        className="mt-1.5 w-full rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
      />

      <label className="mt-3 block text-label font-medium text-text-secondary" htmlFor="rule-query">
        条件
      </label>
      <input
        id="rule-query"
        value={query}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="例如：tag:会议"
        className="mt-1.5 w-full rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 font-mono text-small text-text-primary outline-none focus:border-brand-primary"
      />
      <p className="mt-1.5 text-label text-text-disabled">
        {query.trim() === ''
          ? '和搜索框同一个语法：tag:、todo:、due:、after:、before:、in:、has:、prop:，可以用 or、括号与 -。'
          : found.loading
            ? '正在数…'
            : `这个条件现在能找到 ${String(found.data ?? 0)} 条记录；新记下的会自动带上标签，已经写下的要在「整理已有的…」里点头才会动。`}
      </p>

      <label className="mt-3 block text-label font-medium text-text-secondary" htmlFor="rule-tags">
        加上这些标签
      </label>
      <input
        id="rule-tags"
        value={tags}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setTags(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="例如：#会议 #待跟进"
        className="mt-1.5 w-full rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
      />
      {chosen.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-bg-ui px-2 py-0.5 text-label text-text-secondary"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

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
          disabled={!ready}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          {existing === null ? '添加' : '保存'}
        </button>
      </div>
    </Modal>
  );
};

export default TagRuleDialog;
