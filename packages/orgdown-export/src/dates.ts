/**
 * How an exported document speaks about time (`F-OI-001`).
 *
 * The same words the interface uses — `9月7日 周一` — because an export is the
 * thing on screen leaving the application, and a heading that said `2026-09-07`
 * where the screen said `9月7日 周一` would read like a different document.
 *
 * The source of these labels is here rather than in the application because two
 * renderers need them: the Markdown and the HTML document. The application
 * re-exports them, so its own screens keep importing from one place.
 */

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/**
 * Formats a journal day the way the interface speaks about time.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns e.g. `2026年9月7日 周一`, or the input when it is not a day.
 */
export const formatJournalDay = (day: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) {
    return day;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
};

/**
 * Formats a journal month.
 * @param month - `YYYY-MM`.
 * @returns e.g. `2026年9月`, or the input when it is not a month.
 */
export const formatJournalMonth = (month: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (match === null) {
    return month;
  }

  return `${Number(match[1])}年${Number(match[2])}月`;
};
