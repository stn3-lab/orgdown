// Reading a read-only iCalendar feed (`F-OI-006`, `ADR-0028`, `ADR-0037`).
//
// A calendar the user already keeps somewhere publishes an ICS address, and the
// work OrgDown has to do is exactly this: fetch it and read it. Nothing here
// writes, nothing here remembers: an imported event is a *view* of somebody
// else's file until the user promotes it into their own text.
//
// The parser is deliberately partial, and says so. What a real calendar server
// emits is a large spec; what a person's feed actually contains is a handful of
// properties, and a reader that silently mis-reads the rest is worse than one
// that reads what it knows and leaves the shape of the rest alone:
//
// * **Read**: `UID`, `SUMMARY`, `LOCATION`, `DESCRIPTION`, `DTSTART`, `DTEND`,
//   `X-WR-CALNAME`, `RRULE` (daily / weekly / monthly / yearly, with `INTERVAL`,
//   `COUNT`, `UNTIL` and `BYDAY`), and `EXDATE` for the instances it expands.
// * **Not read**: other `BY*` parts, `RDATE`, `RECURRENCE-ID`, alarm and attendee
//   properties, and anything else — an event with a rule we cannot follow is
//   shown once, at the time it states, rather than at times we guessed.
//
// Times are read as **the wall clock the feed wrote**: a UTC stamp is converted
// to the reader's local time, and a stamp with a `TZID` is taken at face value
// (its own zone's wall clock), because shipping a timezone database to render a
// meeting would be a much larger thing than this. The bridge and the browser run
// on one machine, so "local" means the same thing to both.

/** One occurrence of one event, in the reader's local time. */
export interface IcsEvent {
  /** The feed's own identity for it, which is what makes it recognisable later. */
  readonly uid: string;
  /** What it is called. */
  readonly summary: string;
  /** Where it is, when the feed says. */
  readonly location: string | null;
  /** The feed's description, when it has one. */
  readonly description: string | null;
  /** Local day it starts on, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after midnight it starts, or `null` for an all-day event. */
  readonly startMinutes: number | null;
  /** Minutes after midnight it ends, or `null` when the feed says nothing. */
  readonly endMinutes: number | null;
}

/** What a parsed feed holds. */
export interface IcsFeed {
  /** The calendar's own name, from `X-WR-CALNAME`, when it has one. */
  readonly name: string | null;
  /** The occurrences inside the window asked for, in start order. */
  readonly events: readonly IcsEvent[];
  /** Whether anything had to be left out because it was too large. */
  readonly truncated: boolean;
}

/** The most occurrences one event contributes, so a daily rule cannot flood. */
const MAX_OCCURRENCES_PER_EVENT = 400;

/** The most events a feed contributes. */
const MAX_EVENTS = 1000;

/** The properties a VEVENT is read for, and the ones that carry a date. */
const INTERESTING = new Set(['UID', 'SUMMARY', 'LOCATION', 'DESCRIPTION', 'DTSTART', 'DTEND', 'RRULE', 'EXDATE']);

/** Unfolds the feed: a line starting with a space continues the one before it. */
export const unfoldIcs = (text: string): readonly string[] => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const unfolded: string[] = [];

  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] = `${unfolded[unfolded.length - 1]}${line.slice(1)}`;
      continue;
    }
    unfolded.push(line);
  }

  return unfolded;
};

/** Undoes the escaping iCalendar uses inside a text value. */
const unescapeText = (value: string): string =>
  value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');

/**
 * Reads one property line into its name, parameters and value.
 *
 * The name is upper-cased because the spec says property names are
 * case-insensitive and real feeds disagree; parameters keep their case, because
 * a timezone id is a name that has to match a database.
 */
const readProperty = (
  line: string,
): { readonly name: string; readonly params: ReadonlyMap<string, string>; readonly value: string } | null => {
  const colon = line.indexOf(':');
  if (colon === -1) {
    return null;
  }
  const [head, value] = [line.slice(0, colon), line.slice(colon + 1)];
  const [rawName, ...rawParams] = head.split(';');
  if (rawName === undefined || rawName === '') {
    return null;
  }

  const params = new Map<string, string>();
  for (const param of rawParams) {
    const equals = param.indexOf('=');
    if (equals > 0) {
      params.set(param.slice(0, equals).toUpperCase(), param.slice(equals + 1));
    }
  }

  return { name: rawName.toUpperCase(), params, value };
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** A local day from its parts. */
const localDay = (year: number, month: number, date: number): string =>
  `${year}-${pad(month)}-${pad(date)}`;

/** A date-time as the feed wrote it, in the reader's own time. */
export interface IcsMoment {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after midnight, or `null` for a whole-day value. */
  readonly minutes: number | null;
}

/**
 * Reads a `DTSTART`/`DTEND`/`EXDATE` value.
 *
 * @param value - The property's value, e.g. `20260914T093000Z`.
 * @param params - Its parameters, which say whether it is a date or a moment.
 * @returns The moment, or `null` when the value is not a date at all.
 */
export const parseIcsDateTime = (
  value: string,
  params: ReadonlyMap<string, string> = new Map(),
): IcsMoment | null => {
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly !== null || params.get('VALUE') === 'DATE') {
    const parts = dateOnly ?? /^(\d{4})(\d{2})(\d{2})/.exec(value);
    return parts === null
      ? null
      : {
          day: localDay(Number(parts[1]), Number(parts[2]), Number(parts[3])),
          minutes: null,
        };
  }

  const timed = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(value);
  if (timed === null) {
    return null;
  }

  const [, year, month, date, hour, minute, , utc] = timed;
  if (utc === 'Z') {
    // A UTC stamp is a real moment: the reader sees it on their own clock.
    const at = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(date), Number(hour), Number(minute)),
    );
    return { day: localDay(at.getFullYear(), at.getMonth() + 1, at.getDate()), minutes: at.getHours() * 60 + at.getMinutes() };
  }

  // A floating stamp, or one with a `TZID`: read as the wall clock it states.
  return {
    day: localDay(Number(year), Number(month), Number(date)),
    minutes: Number(hour) * 60 + Number(minute),
  };
};

/** Days in a month, so a monthly rule skips a month that has no 31st. */
const daysInMonth = (year: number, month: number): number =>
  new Date(year, month, 0).getDate();

/** A day, moved by whole days. */
const addDays = (day: string, days: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, date as number);
  at.setDate(at.getDate() + days);
  return localDay(at.getFullYear(), at.getMonth() + 1, at.getDate());
};

/** The Monday of the week a day falls in, which is how weekly rules count. */
const startOfWeek = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = (new Date(year as number, (month as number) - 1, date as number).getDay() + 6) % 7;
  return addDays(day, -weekday);
};

/** The weekday codes `BYDAY` uses, and how far each is from Monday. */
const WEEKDAY_CODES: Readonly<Record<string, number>> = {
  MO: 0,
  TU: 1,
  WE: 2,
  TH: 3,
  FR: 4,
  SA: 5,
  SU: 6,
};

/** One rule, as far as this reader understands it. */
interface Recurrence {
  readonly frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  readonly interval: number;
  readonly count: number | null;
  readonly until: string | null;
  readonly byDay: readonly number[];
}

/**
 * Reads a `RRULE` value, or `null` when it is not one we follow.
 *
 * A rule this reader cannot follow is not an error: the event is shown once, at
 * the time it states, which is the one occurrence the feed is certain about.
 */
const parseRecurrence = (value: string): Recurrence | null => {
  const parts = new Map<string, string>();
  for (const piece of value.split(';')) {
    const equals = piece.indexOf('=');
    if (equals > 0) {
      parts.set(piece.slice(0, equals).toUpperCase(), piece.slice(equals + 1));
    }
  }

  const frequency = (parts.get('FREQ') ?? '').toUpperCase();
  if (frequency !== 'DAILY' && frequency !== 'WEEKLY' && frequency !== 'MONTHLY' && frequency !== 'YEARLY') {
    return null;
  }

  const interval = Number(parts.get('INTERVAL') ?? '1');
  const count = Number(parts.get('COUNT') ?? '');
  const until = parts.get('UNTIL') ?? null;
  const byDay = (parts.get('BYDAY') ?? '')
    .split(',')
    .map((code) => WEEKDAY_CODES[code.trim().toUpperCase().replace(/^[+-]?\d+/, '')] ?? -1)
    .filter((offset) => offset >= 0);

  return {
    frequency,
    interval: Number.isFinite(interval) && interval >= 1 ? Math.floor(interval) : 1,
    count: Number.isFinite(count) && count > 0 ? Math.floor(count) : null,
    until,
    byDay,
  };
};

/** The days a rule puts between `from` and `to`, starting at `first`. */
const occurrencesOf = (
  first: IcsMoment,
  rule: Recurrence,
  window: { readonly from: string; readonly to: string },
): readonly IcsMoment[] => {
  const days: string[] = [];
  const [year, month, date] = first.day.split('-').map(Number);
  let made = 0;

  /*
   * `UNTIL` is a moment, not a day: a rule that ends at 23:59 UTC ends before an
   * eight-o'clock meeting in Shanghai the next morning. A date-only `UNTIL` is
   * compared by day, because that is all it says.
   */
  const until = rule.until === null ? parseIcsDateTime('') : parseIcsDateTime(rule.until);
  const untilMoment =
    until === null
      ? null
      : until.minutes === null
        ? null
        : (() => {
            const [untilYear, untilMonth, untilDate] = until.day.split('-').map(Number);
            return new Date(untilYear as number, (untilMonth as number) - 1, untilDate as number, 0, until.minutes);
          })();

  /** The instant a day-and-time names, in the reader's own time. */
  const momentOf = (day: string, minutes: number | null): Date => {
    const [atYear, atMonth, atDate] = day.split('-').map(Number);
    return new Date(atYear as number, (atMonth as number) - 1, atDate as number, 0, minutes ?? 0);
  };

  /** Whether an occurrence is past the rule's own end, whichever form it came in. */
  const past = (day: string, minutes: number | null): boolean =>
    untilMoment !== null
      ? momentOf(day, minutes).getTime() > untilMoment.getTime()
      : until !== null && until.minutes === null && day > until.day;

  /** Whether a day-and-time is inside the window and allowed by the rule. */
  const keep = (day: string, minutes: number | null): boolean => {
    if (day < window.from || day >= window.to) {
      return false;
    }
    return !past(day, minutes);
  };

  for (let step = 0; step < MAX_OCCURRENCES_PER_EVENT; step += 1) {
    if (rule.count !== null && made >= rule.count) {
      break;
    }

    if (rule.frequency === 'DAILY') {
      const day = addDays(first.day, step * rule.interval);
      made += 1;
      if (past(day, first.minutes)) {
        break;
      }
      if (keep(day, first.minutes)) {
        days.push(day);
      }
      continue;
    }

    if (rule.frequency === 'WEEKLY') {
      const week = startOfWeek(addDays(first.day, step * rule.interval * 7));
      const offsets = rule.byDay.length > 0 ? rule.byDay : [(new Date(year as number, (month as number) - 1, date as number).getDay() + 6) % 7];
      const inWeek = offsets
        .map((offset) => addDays(week, offset))
        .filter((day) => day >= first.day);
      made += inWeek.length;
      if (inWeek.length > 0 && past(inWeek[0] as string, first.minutes)) {
        break;
      }
      for (const day of inWeek) {
        if (keep(day, first.minutes)) {
          days.push(day);
        }
      }
      continue;
    }

    const shiftedByMonths = rule.frequency === 'MONTHLY' ? step * rule.interval : 0;
    const shiftedByYears = rule.frequency === 'YEARLY' ? step * rule.interval : 0;
    const targetYear = (year as number) + shiftedByYears;
    const targetMonth = (month as number) + shiftedByMonths;
    const inThatMonth = new Date(targetYear, targetMonth - 1, 1);
    const dayOfMonth = date as number;

    // A month without this day has no occurrence: 31 January repeats in March.
    const exists = dayOfMonth <= daysInMonth(inThatMonth.getFullYear(), inThatMonth.getMonth() + 1);
    if (exists) {
      const day = localDay(inThatMonth.getFullYear(), inThatMonth.getMonth() + 1, dayOfMonth);
      made += 1;
      if (past(day, first.minutes)) {
        break;
      }
      if (keep(day, first.minutes)) {
        days.push(day);
      }
    }
  }

  return days
    .slice()
    .sort()
    .map((day) => ({ day, minutes: first.minutes }));
};

/**
 * Reads a feed.
 *
 * @param text - The ICS document.
 * @param window - Days to read, `from` included and `to` excluded.
 * @returns The calendar's name and the occurrences inside the window.
 */
export const parseIcs = (
  text: string,
  window: { readonly from: string; readonly to: string },
): IcsFeed => {
  const lines = unfoldIcs(text);
  const events: IcsEvent[] = [];
  let calendarName: string | null = null;
  let inside = false;
  let properties = new Map<string, { readonly value: string; readonly params: ReadonlyMap<string, string> }>();
  let excluded = new Set<string>();
  let truncated = false;

  /** Turns the VEVENT just read into occurrences inside the window. */
  const flush = (): void => {
    const start = properties.get('DTSTART');
    if (start === undefined) {
      return;
    }
    const first = parseIcsDateTime(start.value, start.params);
    if (first === null) {
      return;
    }

    const endProperty = properties.get('DTEND');
    const end = endProperty === undefined ? null : parseIcsDateTime(endProperty.value, endProperty.params);
    const ruleProperty = properties.get('RRULE');
    const rule = ruleProperty === undefined ? null : parseRecurrence(ruleProperty.value);
    const moments =
      rule === null ? [first] : occurrencesOf(first, rule, window);

    const uid = properties.get('UID')?.value ?? '';
    const summary = properties.get('SUMMARY')?.value ?? '';
    const location = properties.get('LOCATION')?.value ?? '';
    const description = properties.get('DESCRIPTION')?.value ?? '';

    for (const moment of moments) {
      if (moment.day < window.from || moment.day >= window.to) {
        continue;
      }
      const key = `${moment.day}T${moment.minutes ?? 'all'}`;
      if (excluded.has(key)) {
        continue;
      }
      if (events.length >= MAX_EVENTS) {
        truncated = true;
        break;
      }
      events.push({
        // An event with no identity is still shown; the summary stands in, so a
        // feed that omits `UID` does not lose its contents.
        uid: uid === '' ? `${summary}@${moment.day}` : uid,
        summary: summary === '' ? '（无标题）' : unescapeText(summary),
        location: location === '' ? null : unescapeText(location),
        description: description === '' ? null : unescapeText(description),
        day: moment.day,
        startMinutes: moment.minutes,
        endMinutes: end === null || end.minutes === null ? null : end.minutes,
      });
    }
    void end;
  };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inside = true;
      properties = new Map();
      excluded = new Set();
      continue;
    }
    if (line === 'END:VEVENT') {
      flush();
      inside = false;
      continue;
    }

    const property = readProperty(line);
    if (property === null) {
      continue;
    }

    if (!inside && property.name === 'X-WR-CALNAME') {
      calendarName = unescapeText(property.value);
      continue;
    }
    if (!inside || !INTERESTING.has(property.name)) {
      continue;
    }
    if (property.name === 'EXDATE') {
      for (const value of property.value.split(',')) {
        const moment = parseIcsDateTime(value.trim(), property.params);
        if (moment !== null) {
          excluded.add(`${moment.day}T${moment.minutes ?? 'all'}`);
        }
      }
      continue;
    }
    properties.set(property.name, { value: property.value, params: property.params });
  }

  return {
    name: calendarName,
    events: events.slice().sort((left, right) => left.day.localeCompare(right.day) || (left.startMinutes ?? 0) - (right.startMinutes ?? 0)),
    truncated,
  };
};
