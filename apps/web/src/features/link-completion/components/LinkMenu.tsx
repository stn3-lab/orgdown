import type { LinkRow } from '../model/link-completion';
import type { LinkScope } from '../hooks/use-link-completion';

/*
 * Indentation per heading depth, written as whole class names: Tailwind builds
 * its stylesheet by reading the source, so a computed `pl-${n}` would produce
 * nothing at all.
 */
const INDENT: Readonly<Record<number, string>> = {
  1: 'pl-3',
  2: 'pl-7',
  3: 'pl-11',
  4: 'pl-15',
  5: 'pl-19',
  6: 'pl-23',
};

interface LinkMenuProps {
  /** Whether this is the note list or the sections of one note. */
  readonly scope: LinkScope;
  /** Rows to offer, already filtered and ranked. */
  readonly rows: readonly LinkRow[];
  /** What was typed after `[[`, so an empty list can say what it looked for. */
  readonly query: string;
  /** Index of the highlighted row. */
  readonly activeIndex: number;
  /** Writes the reference the row stands for. */
  readonly onSelect: (index: number) => void;
  /** Tracks the pointer so hover and keyboard agree on the active row. */
  readonly onHover: (index: number) => void;
}

/**
 * The picker for `[[` (`F-OE-009` US-OE-009.2).
 *
 * Two levels, one menu: the notes first, then the sections of the note the user
 * opened. An empty result still renders, because the user is in the middle of
 * writing a link and Enter at that moment must not post the entry.
 *
 * @param props - Component props.
 * @returns The rendered menu.
 */
const LinkMenu = ({
  scope,
  rows,
  query,
  activeIndex,
  onSelect,
  onHover,
}: LinkMenuProps) => (
  <div className="mt-2 overflow-hidden rounded-[12px] border border-border-subtle bg-bg-subtle shadow-overlay">
    <ul aria-label="链接到文稿" className="max-h-64 overflow-y-auto py-1">
      {rows.length === 0 ? (
        <li className="px-3 py-1.5 text-small text-text-disabled">
          {scope === 'notes' ? `没有匹配「${query}」的文稿` : '这篇文稿还没有标题行，整篇即可'}
        </li>
      ) : (
        rows.map((row, index) => (
          <li key={row.id}>
            <button
              type="button"
              // Keep focus in the editor so the caret never jumps.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onSelect(index)}
              className={`flex w-full items-baseline gap-3 py-1.5 pr-3 text-left text-small ${
                row.level === null ? 'pl-3' : (INDENT[row.level] ?? 'pl-24')
              } ${
                index === activeIndex
                  ? 'bg-bg-ui text-text-primary'
                  : 'text-text-secondary hover:bg-bg-ui-hover'
              }`}
            >
              <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
              {row.detail !== null && (
                <span className="shrink-0 text-label text-text-disabled">{row.detail}</span>
              )}
            </button>
          </li>
        ))
      )}
    </ul>
    <p className="border-t border-border-subtle px-3 py-1 text-label text-text-disabled">
      {scope === 'notes' ? 'Tab 打开某一节 · Esc 收起' : '第一行是整篇 · Esc 收起'}
    </p>
  </div>
);

export default LinkMenu;
