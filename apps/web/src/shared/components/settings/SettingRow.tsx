import type { ReactNode } from 'react';

/**
 * One decision, with its name and its control on the same line (`ADR-0279`).
 *
 * The prototype's grammar: the words on the left, the thing you press on the
 * right, a hairline between one decision and the next. It replaces a stack of
 * full-width controls, where the name of a setting and the setting itself were
 * separated by a paragraph and a horizontal scan.
 *
 * The row has no generic explanation slot. Labels and controls must carry the
 * choice; `status` is reserved for live feedback such as a rejected shortcut,
 * not for prose that teaches the setting.
 *
 * Below `sm` the two halves stack: there is no right-hand column to put a
 * control in when the window is a phone.
 */
const SettingRow = ({
  title,
  status,
  children,
}: {
  readonly title: string;
  /** Live feedback, a validation failure or a consequence that just occurred. */
  readonly status?: ReactNode;
  readonly children: ReactNode;
}) => (
  <div className="flex flex-col gap-2.5 border-b border-border-subtle py-[18px] last:border-b-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-7">
    <div className="min-w-0 sm:max-w-[34rem]">
      <p className="text-ui font-medium text-text-soft">{title}</p>
      {status !== undefined && <div className="mt-1 text-caption text-text-secondary">{status}</div>}
    </div>
    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[320px] sm:justify-end">
      {children}
    </div>
  </div>
);

export default SettingRow;
