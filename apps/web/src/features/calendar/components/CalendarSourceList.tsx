import { CalendarCheck } from 'lucide-react';
import { formatClockDuration } from '@orgdown/orgdown-core';
import { Download } from 'lucide-react';
import { timeByTagCsv } from '@/entities/journal-entry/model/time-by-tag';
import { downloadText } from '@/shared/lib/dom/download-text';
import { UNTAGGED, type TaggedTime } from '@/entities/journal-entry/model/time-by-tag';
import {
  CALENDAR_SOURCES,
  CALENDAR_SOURCE_LABELS,
  type CalendarSource,
} from '../model/calendar';
import { CALENDAR_COLORS } from './calendar-tones';

interface CalendarSourceListProps {
  /** The sources currently drawn. */
  readonly sources: readonly CalendarSource[];
  /** Shows or hides one. */
  readonly onToggle: (source: CalendarSource) => void;
  /**
   * Where the time in the window on screen went, by tag (`ADR-0184`).
   *
   * Read for the **same range** the grid is drawing: a report about a different
   * stretch of time than the one in front of the reader is a second answer to
   * "what am I looking at".
   */
  readonly timeByTag: readonly TaggedTime[];
  /**
   * What the period on screen is called (`2026年9月`), for the exported file's
   * own name (`ADR-0210`).
   *
   * Passed in rather than derived here: this list is handed rows, and only the
   * page knows which stretch of time produced them — the same reason the report
   * follows the grid at all (`ADR-0184`).
   */
  readonly period: string;
}

/**
 * The calendar's own sidebar list, the way Apple Calendar has one.
 *
 * A row per source with a colour and a checkbox: the same four things a day
 * holds, drawn in the four colours the grid uses. Turning one off is how a user
 * asks "just the meetings today" without a filter builder, and the choice stays
 * with the workspace.
 *
 * @param props - Component props.
 * @returns The rendered list.
 */
const CalendarSourceList = ({
  sources,
  onToggle,
  timeByTag,
  period,
}: CalendarSourceListProps) => (
  <nav
    aria-label="日历来源"
    data-calendar-surface="sources"
    className="flex w-44 shrink-0 flex-col gap-0.5 border-t border-border-toolbar pr-5 pt-3"
  >
    <p className="flex items-center gap-1.5 px-1 pb-1 text-label font-medium text-text-secondary">
      <CalendarCheck size={13} strokeWidth={1.75} aria-hidden="true" />
      日历
    </p>
    {CALENDAR_SOURCES.map((source) => {
      const isOn = sources.includes(source);
      return (
        <button
          key={source}
          type="button"
          role="checkbox"
          aria-checked={isOn}
          onClick={() => onToggle(source)}
          className="flex items-center gap-2 rounded-control px-2 py-1.5 text-left text-small text-text-primary transition-colors hover:bg-panel-surface"
        >
          {/*
            Apple's checkbox is a coloured square with a tick, not a native box:
            the colour *is* the calendar, so it has to be visible when the row is
            on and unmistakably absent when it is off.
          */}
          <span
            aria-hidden="true"
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] ${
              isOn ? CALENDAR_COLORS[source].dot : 'border border-border-default'
            }`}
          >
            {isOn && (
              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white" fill="none">
                <path
                  d="M2.5 6.2 4.8 8.5 9.5 3.8"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </span>
          <span className="min-w-0 flex-1 truncate">{CALENDAR_SOURCE_LABELS[source]}</span>
        </button>
      );
    })}
    {/*
      Where the time went (`ADR-0184`). Under the sources because it is the same
      question the grid answers — "what is in this month" — asked about effort
      rather than about appointments.

      The sentence at the bottom is not decoration: an interval counts under
      *every* tag of its document, so the rows deliberately do not add up to the
      total, and a list that did not say so would look like a rounding error.
    */}
    {timeByTag.length > 0 && (
      <div className="mt-4 border-t border-border-toolbar pt-3">
        <div className="flex items-center justify-between gap-1">
          <p className="px-1 text-label font-medium text-text-secondary">时间去向</p>
          {/*
            The rows leave as a spreadsheet (`ADR-0210`), the same numbers in the
            same order. The file has no total on purpose — see the sentence below,
            which the column's own name in the file repeats.
          */}
          <button
            type="button"
            onClick={() => {
              downloadText(
                `orgdown-time-by-tag-${period}.csv`,
                timeByTagCsv(timeByTag),
                'text/csv;charset=utf-8',
              );
            }}
            aria-label="把时间去向导出成 CSV"
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
          >
            <Download size={12} aria-hidden="true" />
            CSV
          </button>
        </div>
        <ul className="mt-1 flex flex-col">
          {timeByTag.map((row) => (
            <li
              key={row.tag}
              className="flex items-baseline justify-between gap-2 rounded-control px-2 py-1 text-small"
            >
              <span className={`min-w-0 truncate ${row.tag === UNTAGGED ? 'text-text-disabled' : 'text-text-primary'}`}>
                {row.tag === UNTAGGED ? row.tag : `#${row.tag}`}
              </span>
              <span className="shrink-0 tabular-nums text-text-secondary">
                {formatClockDuration(row.minutes)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-1 px-2 text-label text-text-disabled">
          同一条记录带多个标签时，时间会算在每个标签下，所以各项相加会大于总时长。
        </p>
      </div>
    )}
  </nav>
);

export default CalendarSourceList;
