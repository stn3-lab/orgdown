import type { OrgStamp } from '@orgdown/orgdown-core';
import { formatJournalDay } from './format-captured-at';

const pad = (value: number): string => String(value).padStart(2, '0');

/** A clock time of day, from minutes after local midnight. */
const clockOf = (minutes: number): string =>
  `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;

/**
 * Says a moment the way this application says dates (`§9`).
 *
 * "Dates are written as they are spoken: `2026年9月7日 周一` in a heading,
 * `9月7日 19:59` on a card. The ISO spelling is a file name, not a label." A
 * timestamp written inside a sentence is the first case: it is a moment in a
 * document, not a label beside today, so the year stays — a stamp is read by
 * someone who may open the note years later, and a date without its year is a
 * fact the reading surface cannot recover from anything around it.
 *
 * Only the *spelling* is dropped: which day, which clock, and whether it was a
 * range are all still on screen. `readValueSpans` refuses to offer a stamp that
 * carries a repeater or a warning period, because those would have nowhere to
 * go — a value is only drawn as a shape when the shape loses nothing
 * (`ADR-0257`).
 *
 * @param stamp - The moment, as core read it from the line.
 * @returns e.g. `2026年9月21日 周一`, or `… 09:12`, or `… 09:12–10:30`.
 */
export const spokenStamp = (stamp: OrgStamp): string => {
  const day = formatJournalDay(stamp.day);
  if (stamp.startMinutes === null) {
    return day;
  }

  const range = stamp.endMinutes === null ? '' : `–${clockOf(stamp.endMinutes)}`;
  return `${day} ${clockOf(stamp.startMinutes)}${range}`;
};
