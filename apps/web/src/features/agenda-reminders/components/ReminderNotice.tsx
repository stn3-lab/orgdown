import { AlarmClock, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useReviewReminder } from '@/features/review-reminder/hooks/use-review-reminder';
import { useAgendaReminders } from '../hooks/use-agenda-reminders';

/**
 * What is due now, in the corner of the window (`F-TPM-001`, `ADR-0042`).
 *
 * One line, one link, one way to be done with it. It is drawn by the shell's
 * layout rather than by a page, because "your deadline is today" is not a fact
 * about the page somebody happens to be standing on — and it never becomes an
 * operating-system notification: that is the desktop shell's business, with its
 * own permission, and a web page that popped one up would be asking for trust it
 * has not been given.
 *
 * @returns The notice, or nothing.
 */
const ReminderNotice = () => {
  const { reminder, dismiss } = useAgendaReminders();
  const { nudge, dismiss: dismissReview } = useReviewReminder();

  /*
   * One notice at a time, and the agenda's promise goes first: something that is
   * due today outranks a habit. The nudge that loses stays pending, so it is
   * still there when the deadline has been dealt with.
   */
  const view =
    reminder !== null
      ? {
          label: reminder.kind === 'deadline' ? '有一件事到期了' : '就要开始了',
          title: reminder.title,
          detail: reminder.detail,
          href: reminder.href,
          action: '去看看',
          quiet: '关掉窗口就不再提醒',
          onDismiss: dismiss,
        }
      : nudge === null
        ? null
        : {
            // A settled task is about something specific; the schedule is about
            // the habit. They are the same sentence with different subjects.
            label: nudge.kind === 'task' ? '这件事做完了' : '到回顾的时候了',
            title: nudge.title,
            detail: nudge.detail,
            href: nudge.href,
            action: '开始回顾',
            /*
             * Two different promises, and saying the wrong one would be a lie
             * the user catches on the next launch (`ADR-0165`): a settled task
             * is remembered for this session, while the review remembers the
             * occurrence it spoke about — beside the workspace, so opening the
             * window again does not ask twice.
             */
            quiet:
              nudge.kind === 'task' ? '关掉窗口就不再提醒' : '这一次说过就不再提',
            onDismiss: dismissReview,
          };

  if (view === null) {
    return null;
  }

  return (
    <aside
      aria-label="提醒"
      /* The card's body is not pressable, so it does not take the page's wheel (`ADR-0258`). */
      data-floating-notice
      /*
        A window this short is a phone with the keyboard up, where the notice
        would cover the only writing on screen; the reminder is not lost — it
        stays pending and speaks again on the agenda surface (`ADR-0285`).

        The notice belongs between the chrome and the work card at every width.
        A corner card looked quieter, but it covered task rows, note text and
        settings at desktop widths: a reminder may take space, never somebody
        else's words.
      */
      className="relative z-40 mx-3 mb-2 flex min-h-9 items-center gap-2 border-b border-border-subtle px-1 pb-2 text-label [@media(max-height:420px)]:hidden"
    >
      <AlarmClock
        size={13}
        strokeWidth={1.6}
        aria-hidden="true"
        className="shrink-0 text-text-secondary"
      />
      <div className="flex min-w-0 flex-1 items-baseline gap-x-3">
        <p className="min-w-0 truncate text-ui font-medium text-text-primary">{view.title}</p>
        <p className="shrink-0 text-caption text-text-secondary">
          {view.detail === '' ? view.label : view.detail}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Link
          to={view.href}
          onClick={view.onDismiss}
          className="inline-flex h-7 items-center justify-center rounded-[8px] bg-brand-primary px-3 text-label font-medium text-on-accent"
        >
          {view.action}
        </Link>
        <button
          type="button"
          onClick={view.onDismiss}
          title={view.quiet}
          aria-label="知道了"
          className="grid size-7 place-items-center rounded-full text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <X size={14} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
};

export default ReminderNotice;
