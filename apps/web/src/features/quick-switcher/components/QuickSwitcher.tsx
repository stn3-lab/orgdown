import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { History, Pin } from 'lucide-react';
import Modal from '@/shared/components/Modal';
import SheetHeader from '@/shared/components/SheetHeader';
import { rankQuickTargets, type QuickTarget } from '../model/quick-switcher';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface QuickSwitcherProps {
  /** Whether the switcher is on screen. */
  readonly open: boolean;
  /**
   * What the picker is asking for (`F-OE-005` US6, `F-CI-003` US3.4).
   *
   * The same list answers two questions — "take me there" and "put this
   * there" — and the only thing that differs is one word of copy. Two pickers
   * would be two sets of ranking rules.
   */
  readonly title?: string;
  /** Every note the workspace has. */
  readonly targets: readonly QuickTarget[];
  /** Whether the notes are still being read. */
  readonly loading: boolean;
  /** Opens the chosen note. */
  readonly onOpen: (target: QuickTarget) => void;
  /** Dismisses the switcher. */
  readonly onClose: () => void;
}

/**
 * Jumping to a note by name (`F-OE-005` US-OE-005.6).
 *
 * The same shape as the command palette (`F-OE-002`), over a different list: one
 * field, rows, `↑`/`↓`, `Enter`, `Escape`. That is the point — the two are opened
 * by neighbouring chords and a reader who can drive one can drive the other.
 *
 * It shows what it knows: while the notes are being read the field says so, and
 * a query that matches nothing says that rather than showing an empty box.
 *
 * @param props - Component props.
 * @returns The rendered switcher.
 */
const QuickSwitcher = ({
  open,
  title = '跳到文稿',
  targets,
  loading,
  onOpen,
  onClose,
}: QuickSwitcherProps) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => rankQuickTargets(targets, query), [targets, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      // The field takes the caret as soon as the switcher appears: the user
      // opened it to type.
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const choose = (target: QuickTarget) => {
    onClose();
    onOpen(target);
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
        choose(active.target);
      }
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose}>
      <SheetHeader title={title} onClose={onClose} />
      {/*
        The rule belongs to the list under the field rather than to the field, so
        it stays straight while the ring follows the field's own radius
        (`index.css`, "a ring takes the shape of the field").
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
          aria-label="跳转到文稿"
          placeholder="输入文稿标题…"
          data-field
          className="w-full rounded-control bg-transparent text-h3-d font-medium text-text-primary outline-none placeholder:text-text-disabled"
        />
      </div>

      <ul aria-label="文稿列表" className="mt-2 max-h-80 overflow-y-auto">
        {matches.map(({ target, match }, index) => (
          <li key={target.slug}>
            <button
              type="button"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(target)}
              className={`flex w-full items-center justify-between gap-4 rounded-[8px] px-3 py-2 text-left text-small ${
                index === activeIndex ? 'bg-bg-ui text-text-primary' : 'text-text-secondary'
              }`}
            >
              <span className="flex min-w-0 flex-1 items-baseline gap-2">
                <span className="truncate">{target.title}</span>
                {/*
                  A row offered for an **alias** says which name matched
                  (`ADR-0197`): a note whose title does not contain what was typed
                  is a puzzle otherwise, and the reader may not know that this
                  note answers to that word at all.
                */}
                {match?.via === 'alias' && (
                  <span className="shrink-0 text-label text-text-disabled">{match.name}</span>
                )}
              </span>
              {/*
                Which of these the workspace keeps at hand (`US-OE-005.8`). The
                glyph is a mark here and not a control: the switcher's job is to
                go somewhere, and pinning happens where the note is on screen.
              */}
              {target.pinned === true && (
                <Pin size={12} aria-hidden="true" className="shrink-0 text-brand-primary" />
              )}
              {/*
                A note whose tab was just closed (`AC-OE-005.5`), said in the same
                place the pin is: the row is where the reader is about to click,
                so the context for why it is here belongs on the row.
              */}
              {target.recentlyClosed === true && (
                <History size={12} aria-hidden="true" className="shrink-0 text-text-disabled" />
              )}
            </button>
          </li>
        ))}
      </ul>

      {matches.length === 0 && (
        <p className="mt-2 px-3 py-2 text-small text-text-disabled">
          {loading ? '正在读取文稿…' : '没有匹配的文稿。'}
        </p>
      )}
    </Modal>
  );
};

export default QuickSwitcher;
