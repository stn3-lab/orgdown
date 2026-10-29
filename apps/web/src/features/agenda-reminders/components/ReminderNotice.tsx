import { AlarmClock } from 'lucide-react';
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
        Above the compact shell's bar on a narrow window (`ADR-0123`).

        A window this short is a phone with the keyboard up, where the notice
        would cover the only writing on screen; the reminder is not lost — it
        stays pending and speaks again on the agenda surface (`ADR-0285`).
      */
      className="fixed bottom-16 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-card border border-border-default bg-bg-subtle px-4 py-3 shadow-overlay lg:bottom-4 [@media(max-height:420px)]:hidden"
    >
      <p className="flex items-center gap-2 text-label text-text-secondary">
        <AlarmClock size={13} strokeWidth={1.6} aria-hidden="true" />
        {view.label}
      </p>
      <p className="mt-1 text-body font-medium text-text-primary">{view.title}</p>
      <p className="mt-0.5 text-small text-text-secondary">{view.detail}</p>
      <div className="mt-2 flex items-center gap-2">
        <Link
          to={view.href}
          onClick={view.onDismiss}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
        >
          {view.action}
        </Link>
        <button
          type="button"
          onClick={view.onDismiss}
          className="rounded-full px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          知道了
        </button>
        <span className="ml-auto text-label text-text-disabled">{view.quiet}</span>
      </div>
    </aside>
  );
};

export default ReminderNotice;
