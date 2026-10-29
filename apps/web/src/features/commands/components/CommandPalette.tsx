import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import { describeKeys } from '@/shared/lib/text/key-glyphs';
import { useCommandHost } from '../command-context';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface CommandPaletteProps {
  /** Whether the palette is visible. */
  readonly open: boolean;
  /** Dismisses the palette. */
  readonly onClose: () => void;
}

/**
 * The command palette (`F-OE-002`).
 *
 * Every registered action is reachable here, which is what keeps features from
 * becoming keyboard-only: a command that is not on screen can still be found by
 * name.
 *
 * @param props - Component props.
 * @returns The rendered palette.
 */
const CommandPalette = ({ open, onClose }: CommandPaletteProps) => {
  const { find, run } = useCommandHost();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => find(query), [find, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const execute = (id: string) => {
    onClose();
    void run(id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (matches.length === 0 ? 0 : (index + 1) % matches.length));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) =>
        matches.length === 0 ? 0 : (index - 1 + matches.length) % matches.length,
      );
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const active = matches[activeIndex];
      if (active !== undefined) {
        execute(active.id);
      }
    }
  };

  return (
    <Modal open={open} title="命令面板" onClose={onClose}>
      <SheetHeader title="命令面板" onClose={onClose} />
      {/*
        The rule under the field belongs to the list that follows it, not to the
        field: it stays a straight line while the ring follows the field's own
        radius (`index.css`, "a ring takes the shape of the field").
      */}
      <div className="border-b border-border-subtle pb-3">
        <input
          ref={inputRef}
          value={query}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          aria-label="搜索命令"
          placeholder="输入命令名称…"
          data-field
          className="w-full rounded-control bg-transparent text-h3-d font-medium text-text-primary outline-none placeholder:text-text-disabled"
        />
      </div>

      <ul aria-label="命令列表" className="mt-2 max-h-80 overflow-y-auto">
        {matches.map((command, index) => (
          <li key={command.id}>
            <button
              type="button"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => execute(command.id)}
              className={`flex w-full items-center justify-between gap-4 rounded-[8px] px-3 py-2 text-left text-small ${
                index === activeIndex ? 'bg-bg-ui text-text-primary' : 'text-text-secondary'
              }`}
            >
              <span className="truncate">{command.title}</span>
              {command.shortcut !== undefined && (
                <kbd className="shrink-0 text-label text-text-disabled">
                  {command.shortcutLabel ?? describeKeys(command.shortcut ?? '')}
                </kbd>
              )}
            </button>
          </li>
        ))}
      </ul>

      {matches.length === 0 && (
        <p className="mt-2 px-3 py-2 text-small text-text-disabled">没有匹配的命令。</p>
      )}
    </Modal>
  );
};

export default CommandPalette;
