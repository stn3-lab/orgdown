const pad = (value: number): string => String(value).padStart(2, '0');

const isSameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const parseTimestamp = (isoTimestamp: string): Date | null => {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Parses the workspace's canonical local-day spelling.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns A local date, or `null` when the value is not a real calendar day.
 */
const parseJournalDay = (day: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) {
    return null;
  }
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toLocalDay(date) === day ? date : null;
};

/**
 * Renders a moment as the local calendar day.
 * @param date - Moment to convert.
 * @returns Local day, `YYYY-MM-DD`.
 */
export const toLocalDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * The Chinese names of the week, for the two places a day is written out.
 */
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/**
 * Names a calendar day for both the fixed reading stamp and the stream gutter.
 *
 * "今天" stays relative, a date in the current year drops the year, and an
 * earlier year keeps it. Keeping this in one function is what stops the two
 * places from drifting into different date vocabularies.
 *
 * @param date - Parsed local date.
 * @param todayDay - Local day the reader is in, `YYYY-MM-DD`.
 * @returns e.g. `今天`, `9月7日 周一` or `2025年9月7日 周一`.
 */
const formatJournalDayFromDate = (date: Date, todayDay: string): string => {
  if (toLocalDay(date) === todayDay) {
    return '今天';
  }
  const sameYear = String(date.getFullYear()) === todayDay.slice(0, 4);
  const year = sameYear ? '' : `${date.getFullYear()}年`;
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
};

/**
 * Names one local day using the same vocabulary as the toolbar.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @param todayDay - Local day the reader is in, `YYYY-MM-DD`.
 * @returns e.g. `今天`, `9月7日 周一` or `2025年9月7日 周一`.
 */
export const formatJournalDayLabel = (day: string, todayDay: string): string => {
  const date = parseJournalDay(day);
  return date === null ? day : formatJournalDayFromDate(date, todayDay);
};

/**
 * Renders the time of day, for the muted label beside a journal block.
 * @param isoTimestamp - ISO 8601 timestamp.
 * @returns Local `HH:mm`, or an empty string when the timestamp is unusable.
 */
export const formatTimeOfDay = (isoTimestamp: string): string => {
  const date = parseTimestamp(isoTimestamp);
  return date === null ? '' : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Formats the moment an entry was captured, the way a card prints it.
 *
 * The whole moment — year, day, weekday and clock — rather than a short stamp,
 * because an entry card has to be readable on its own: the day heading above it
 * scrolls away, and Apple's Journal prints exactly this (its cards carry
 * "Sun, Jun 22, 2025 at 20:59" under a heading that only says the month). The
 * weekday earns its place for the same reason the day heading keeps it — "which
 * day was that" is the question a stream of days is read with (`ADR-0122`).
 *
 * @param isoTimestamp - ISO 8601 timestamp.
 * @returns e.g. `2026年9月14日 周一 09:12`, or an empty string when unreadable.
 */
export const formatEntryStamp = (isoTimestamp: string): string => {
  const date = parseTimestamp(isoTimestamp);
  if (date === null) {
    return '';
  }

  const day = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Names the record at the reader's scroll focus.
 *
 * The toolbar is about place rather than identity: today keeps the familiar
 * relative word, another day says the date and clock, and a past year keeps
 * the year because "10月24日" alone would be ambiguous there.
 *
 * @param isoTimestamp - ISO 8601 timestamp of the focused record.
 * @param todayDay - Local day the window is showing, `YYYY-MM-DD`.
 * @returns e.g. `今天 09:12` or `10月24日 周六 21:00`.
 */
export const formatJournalFocusStamp = (
  isoTimestamp: string,
  todayDay: string,
): string => {
  const date = parseTimestamp(isoTimestamp);
  if (date === null) {
    return '';
  }

  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${formatJournalDayFromDate(date, todayDay)} ${time}`;
};

/**
 * Formats a capture timestamp for the Inbox list.
 *
 * Recent entries use a relative day so the log scans quickly; anything older
 * falls back to an unambiguous absolute date.
 *
 * @param isoTimestamp - ISO 8601 timestamp.
 * @param now - Reference point, injectable for tests.
 * @returns A short, human-readable label.
 */
export const formatCapturedAt = (isoTimestamp: string, now: Date = new Date()): string => {
  const date = parseTimestamp(isoTimestamp);
  if (date === null) {
    return isoTimestamp;
  }

  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (isSameDay(date, now)) {
    return `今天 ${time}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) {
    return `昨天 ${time}`;
  }

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
};

/**
 * Formats a journal day the way the interface speaks about time.
 *
 * Local long form rather than `2026-09-07`: the ISO spelling is a file name, and
 * a heading is read, not parsed. The weekday is kept because "which day was
 * that" is the question a stream of days is scanned with.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns e.g. `2026年9月7日 周一`, or the input when it cannot be parsed.
 */
export const formatJournalDay = (day: string): string => {
  const date = parseJournalDay(day);
  if (date === null) {
    return day;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
};

/**
 * Formats a day the way a **card** speaks about time (`§9`).
 *
 * "Dates are written as they are spoken: `2026年9月7日 周一` in a heading,
 * `9月7日 19:59` on a card. The ISO spelling is a file name, not a label." A
 * metadata row inside a card is the second case, and it is where the ISO
 * spelling leaks in: nothing looks broken when `2026-09-17` sits beside an
 * excerpt, which is exactly why it survived (found by `spoken-dates-probe`).
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns e.g. `9月7日`, or the input when it cannot be parsed.
 */
export const formatCardDay = (day: string): string => {
  const date = parseJournalDay(day);
  if (date === null) {
    return day;
  }
  return `${date.getMonth() + 1}月${date.getDate()}日`;
};

/**
 * Formats a journal month, for a stream grouped by month.
 * @param month - Local month, `YYYY-MM`.
 * @returns e.g. `2026年9月`, or the input when it cannot be parsed.
 */
export const formatJournalMonth = (month: string): string => {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (match === null) {
    return month;
  }

  return `${Number(match[1])}年${Number(match[2])}月`;
};
