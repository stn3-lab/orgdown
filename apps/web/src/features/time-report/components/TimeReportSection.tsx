import { formatClockDuration } from '@orgdown/orgdown-core';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { downloadText } from '@/shared/lib/dom/download-text';
import { timeReportCsv, type TimeReport } from '../model/time-report';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
} from '@/shared/components/layouts/PageFrame';

interface TimeReportSectionProps {
  /** What the period adds up to. */
  readonly report: TimeReport;
  /** How many tasks are listed before the rest are counted. */
  readonly limit?: number;
}

/** How many tasks the section lists by default. */
const DEFAULT_LIMIT = 8;

/**
 * Where the time went (`F-TPM-007`).
 *
 * The report the feature document named as missing, drawn the way this page
 * draws everything else: a quiet card, one row per task, the length of the bar
 * being the amount of time. A row opens a search for the task's own words,
 * because the next question after "where did the time go" is "show me that
 * work" — and the search already exists.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const TimeReportSection = ({ report, limit = DEFAULT_LIMIT }: TimeReportSectionProps) => {
  if (report.entries.length === 0) {
    return (
      <p className="text-small text-text-disabled">
        最近 {report.days} 天还没有计时记录。任务上的 ⏱ 键开始、再按一次结束就会记在这里。
      </p>
    );
  }

  const shown = report.entries.slice(0, limit);
  const longest = shown[0]?.minutes ?? 1;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-small text-text-secondary">
          最近 {report.days} 天一共记了{' '}
          <span className="font-medium tabular-nums text-text-primary">
            {formatClockDuration(report.total)}
          </span>
          ，花在 {report.entries.length} 件任务上。
        </p>
        {/*
          The numbers leave as a spreadsheet (`ADR-0209`), because that is what
          people do with tracked time: bill it, chart it, keep it. The file is the
          card's own rows — nothing is recomputed on the way out.
        */}
        <button
          type="button"
          onClick={() => {
            downloadText(
              `orgdown-time-report-${report.days}d.csv`,
              timeReportCsv(report),
              'text/csv;charset=utf-8',
            );
          }}
          aria-label="把计时报表导出成 CSV"
          className={`${PAGE_ACTION_CLASS} shrink-0`}
        >
          <Download size={13} aria-hidden="true" />
          导出 CSV
        </button>
      </div>
      <ul className={PAGE_LEDGER_CLASS}>
        {shown.map((entry) => (
          <li key={entry.title} className={PAGE_LEDGER_ROW_CLASS}>
            <Link
              to={`/?q=${encodeURIComponent(entry.title)}`}
              className="flex items-center gap-3 px-1 py-2.5 transition-colors"
            >
              <span className="w-36 shrink-0 truncate text-small text-text-primary" title={entry.title}>
                {entry.title}
              </span>
              {/*
                The bar is relative to the longest task in the list, because a
                report is read by comparing rows rather than against a scale
                nobody can see.
              */}
              <span
                aria-hidden="true"
                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-quiet-surface"
              >
                <span
                  className="block h-full rounded-full bg-brand-primary"
                  style={{ width: `${Math.max(4, Math.round((entry.minutes / longest) * 100))}%` }}
                />
              </span>
              <span className="w-12 shrink-0 text-right text-small tabular-nums text-text-secondary">
                {formatClockDuration(entry.minutes)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {report.entries.length > shown.length && (
        <p className="text-label text-text-disabled">还有 {report.entries.length - shown.length} 件没列出来。</p>
      )}
    </div>
  );
};

export default TimeReportSection;
