/**
 * When a file was last touched, in the words the list speaks (`§9`).
 *
 * A list of documents is scanned, not read, so the stamp has to be short and
 * relative while "how long ago" is still the useful question — a minute, an
 * hour — and absolute once the answer stops being "recently": `9月7日`, and the
 * year when it is another one. The ISO spelling stays in the file name.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Whether two dates fall on the same local day. */
const isSameDay = (left: Date, right: Date): boolean =>
  left.getFullYear() === right.getFullYear() &&
  left.getMonth() === right.getMonth() &&
  left.getDate() === right.getDate();

/**
 * Formats a modification time for a list row.
 *
 * @param epochMs - Milliseconds since the epoch, as the carrier reports them.
 * @param now - Reference point, injectable for tests.
 * @returns e.g. `刚刚`, `12 分钟前`, `今天 09:20`, `昨天`, `9月7日`, `2024年1月2日`.
 */
export const formatRelativeTime = (epochMs: number, now: Date = new Date()): string => {
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const elapsed = now.getTime() - date.getTime();
  // A clock that is behind the file's stamp still describes something that
  // just happened; "-3 分钟前" would be the machine talking about itself.
  if (elapsed < MINUTE) {
    return '刚刚';
  }
  if (elapsed < HOUR) {
    return `${Math.floor(elapsed / MINUTE)} 分钟前`;
  }
  if (isSameDay(date, now)) {
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `今天 ${hours}:${minutes}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) {
    return '昨天';
  }

  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
};
