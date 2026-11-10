import { Link } from 'react-router-dom';
import { Square } from 'lucide-react';
import { formatClockDuration } from '@orgdown/orgdown-core';
import { useTimeTracking } from '../hooks/use-time-tracking';

/**
 * The clock that is running, wherever the user is (`F-TPM-007` AC1.5).
 *
 * A clock is a fact about the window rather than about a page — the user starts
 * one on the task list and then goes back to writing — so the indicator lives in
 * the rail, where it is on screen from every page. It answers two questions
 * without being opened: what is being timed, and for how long.
 *
 * It renders nothing when no clock runs: an indicator that is always there has
 * to say something when there is nothing to say, and the rail has no room for a
 * row that means "nothing".
 *
 * @returns The indicator, or `null`.
 */
const RunningClock = () => {
  const { running, elapsedMinutes, isBusy, stop } = useTimeTracking();

  if (running === null) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-1 flex items-center gap-2 rounded-control bg-brand-primary/10 px-3 py-2"
    >
      {/*
        The task's own words are what the user recognises; the document is the
        fallback for a clock written on something a task list does not show.
      */}
      <Link
        to="/tasks?list=all"
        title={`${running.task.text} · ${running.label}`}
        className="min-w-0 flex-1 rounded-control text-small text-text-primary transition-colors hover:bg-bg-ui-hover"
      >
        <span className="block truncate">{running.task.text}</span>
        <span className="block text-label tabular-nums text-text-secondary">
          计时中 · {formatClockDuration(elapsedMinutes)}
        </span>
      </Link>
      <button
        type="button"
        aria-label={`停止计时：${running.task.text}`}
        disabled={isBusy}
        onClick={() => {
          void stop();
        }}
        className="shrink-0 rounded-full p-1 text-brand-primary transition-colors hover:bg-bg-ui-hover disabled:opacity-40"
      >
        <Square size={14} />
      </button>
    </div>
  );
};

export default RunningClock;
