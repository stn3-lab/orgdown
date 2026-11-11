import { ChevronDown, ChevronRight } from 'lucide-react';

interface JournalDayHeaderProps {
  /** The day's spoken name, e.g. `今天` or `2026年1月5日 周一`. */
  readonly label: string;
  /** The full date when `label` is the relative word `今天`. */
  readonly date?: string | undefined;
  /** Count and clock span, also used while the day is folded. */
  readonly summary: string;
  /** The day's task, source and tag facts. */
  readonly detail: string;
  /** Whether the records below the chapter are hidden. */
  readonly isFolded: boolean;
  /** Toggles the chapter. */
  readonly onToggle: () => void;
}

/**
 * The chapter marker for one day in the stream.
 *
 * It is a section boundary rather than a card: a rule, a date, a compact
 * description of what the day holds, and one disclosure control. The summary
 * remains visible when the day is folded, so a long journal can be scanned
 * without opening every section.
 *
 * @param props - Component props.
 * @returns The rendered day header.
 */
const JournalDayHeader = ({
  label,
  date,
  summary,
  detail,
  isFolded,
  onToggle,
}: JournalDayHeaderProps) => (
  <header
    data-journal-day-header
    className="mb-3 border-t border-border-subtle pt-3"
  >
    <h2>
      <button
        type="button"
        aria-expanded={!isFolded}
        onClick={onToggle}
        data-hit-target
        className="group/day grid w-full grid-cols-[20px_minmax(0,1fr)] items-start gap-x-2 rounded-control py-1 text-left [--hit-ring:-4px] sm:grid-cols-[36px_minmax(0,1fr)] sm:gap-x-8"
      >
        <span
          data-hover-affordance
          className="mt-[1px] grid size-5 shrink-0 place-items-center justify-self-start rounded-control text-text-disabled opacity-60 transition-opacity group-hover/day:opacity-100 group-focus-visible/day:opacity-100 sm:justify-self-end"
        >
          {isFolded ? (
            <ChevronRight size={16} strokeWidth={1.6} />
          ) : (
            <ChevronDown size={16} strokeWidth={1.6} />
          )}
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-x-3">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span className="text-ui font-medium text-text-primary">{label}</span>
            {date !== undefined && date !== label && (
              <span className="font-mono text-caption tabular-nums text-text-disabled">
                {date}
              </span>
            )}
          </span>
          <span className="min-w-0 font-mono text-caption tabular-nums text-text-disabled sm:ml-auto sm:text-right">
            {summary}
            {detail !== '' && (
              <span className="ml-2 font-sans text-caption text-text-disabled">
                {detail}
              </span>
            )}
          </span>
        </span>
      </button>
    </h2>
  </header>
);

export default JournalDayHeader;
