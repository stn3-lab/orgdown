import type { QuerySuggestion } from '@orgdown/orgdown-index';

/** What each kind of row is, in the words the user reads. */
const KIND_LABELS: Readonly<Record<QuerySuggestion['kind'], string>> = {
  field: '过滤器',
  value: '取值',
  tag: '工作区里的标签',
};

interface SearchSuggestionsProps {
  /** Rows to offer, already computed. */
  readonly rows: readonly QuerySuggestion[];
  /** Index of the highlighted row. */
  readonly activeIndex: number;
  /** Writes the row into the query. */
  readonly onSelect: (index: number) => void;
  /** Tracks the pointer so hover and keyboard agree. */
  readonly onHover: (index: number) => void;
}

/**
 * The query language, offered where it is being typed (`F-IA-003` AC5).
 *
 * A listbox rather than a hint: the rows are things the user can take, and the
 * keyboard reaches them without a mouse. It says what each row *is* — a filter,
 * one of its values, a tag this workspace actually has — because "tag:" and
 * "读书" are two different kinds of help.
 *
 * @param props - Component props.
 * @returns The rendered list, or nothing when there is nothing to offer.
 */
const SearchSuggestions = ({
  rows,
  activeIndex,
  onSelect,
  onHover,
}: SearchSuggestionsProps) => {
  if (rows.length === 0) {
    return null;
  }

  return (
    <ul
      role="listbox"
      aria-label="查询建议"
      className="absolute left-0 right-0 top-full z-10 mt-2 overflow-hidden rounded-card border border-border-subtle bg-bg-base shadow-overlay"
    >
      {rows.map((row, index) => (
        <li key={`${row.kind}:${row.insert}`} role="option" aria-selected={index === activeIndex}>
          <button
            type="button"
            onMouseEnter={() => onHover(index)}
            // The press must not blur the box first: that would close the menu
            // before the click lands on it.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(index)}
            className={`flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-small transition-colors ${
              index === activeIndex ? 'bg-bg-ui text-text-primary' : 'text-text-secondary'
            }`}
          >
            <span className="min-w-0 flex-1 truncate font-mono">{row.label}</span>
            <span className="text-label text-text-disabled">{KIND_LABELS[row.kind]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export default SearchSuggestions;
