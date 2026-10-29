import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import Modal from '@/shared/components/Modal';
import { TEMPLATE_DIRECTORY } from '@orgdown/orgdown-core';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface SaveTemplateDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Writes the template. */
  readonly onSave: (name: string) => void;
  /** Dismisses the dialog without writing. */
  readonly onClose: () => void;
}

/**
 * Names a template made from what is already written (`F-OE-011` US-OE-011.2).
 *
 * The content is not shown again: the user is looking at it, and repeating a
 * paragraph in a dialog would only make it something to read instead of
 * something to name.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const SaveTemplateDialog = ({
  open,
  onSave,
  onClose,
}: SaveTemplateDialogProps) => {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName('');
      inputRef.current?.focus();
    }
  }, [open]);

  const submit = (): void => {
    const trimmed = name.trim();
    if (trimmed === '') {
      return;
    }
    onSave(trimmed);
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
    <Modal open={open} title="存为模板" onClose={onClose}>
      <h2 className="text-h3-d font-semibold text-text-primary">把这一段留下当模板</h2>
      <p className="mt-1 text-small text-text-secondary">
        存进 <code className="font-mono">{TEMPLATE_DIRECTORY}/</code>
        ，写法就是普通 Org 文件，随时可以打开改。日期写成{' '}
        <code className="font-mono">%&lt;%Y-%m-%d&gt;</code>，用它的时候才会变成那天的日期。
      </p>

      <input
        ref={inputRef}
        value={name}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="模板名称"
        placeholder="例如：每周复盘"
        className="mt-4 w-full rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
      />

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
          存为模板
        </button>
      </div>
    </Modal>
  );
};

export default SaveTemplateDialog;
