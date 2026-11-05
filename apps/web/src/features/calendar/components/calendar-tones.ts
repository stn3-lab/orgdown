import type { CalendarSource, CalendarItem } from '../model/calendar';

/**
 * The calendar's colours, taken from Apple's system palette — which is the
 * palette this product already speaks (`packages/design-tokens`).
 *
 * Apple Calendar draws every event as a filled block in its calendar's colour,
 * with the name and the time in white; the source list repeats those colours as
 * little squares. That is the whole colour system: one colour per source, and
 * red for "now", which is not a calendar but the moment.
 */
export const CALENDAR_COLORS: Readonly<
  Record<
    CalendarSource,
    {
      /** The square in the source list, and a dot in the month grid. */
      readonly dot: string;
      /** An event block on the grid. */
      readonly block: string;
      /** A bar in the month grid or the all-day row. */
      readonly bar: string;
      /** A soft wash for a whole cell, e.g. today in the month grid. */
      readonly wash: string;
    }
  >
> = {
  event: {
    dot: 'bg-brand-primary',
    block: 'bg-brand-primary text-on-accent',
    bar: 'bg-brand-primary/15 text-brand-primary',
    wash: 'bg-brand-primary/10',
  },
  planned: {
    dot: 'bg-accents-teal',
    block: 'bg-accents-teal text-on-accent',
    bar: 'bg-accents-teal/15 text-accents-teal',
    wash: 'bg-accents-teal/10',
  },
  deadline: {
    dot: 'bg-functional-error',
    block: 'bg-functional-error text-on-accent',
    bar: 'bg-functional-error/15 text-functional-error',
    wash: 'bg-functional-error/10',
  },
  recorded: {
    dot: 'bg-semantic-done',
    block: 'bg-semantic-done text-on-accent',
    bar: 'bg-semantic-done/15 text-text-secondary',
    wash: 'bg-semantic-done/10',
  },
  /*
   * Amber, and the last colour in the palette that is not already a statement:
   * an imported event is neither a plan (teal) nor a promise (red) nor a record
   * (grey), and it is not the user's own appointment (blue) either. It has to
   * look like something passing through, because that is what it is.
   */
  imported: {
    dot: 'bg-accents-amber',
    block: 'bg-accents-amber text-on-accent',
    bar: 'bg-accents-amber/15 text-accents-amber',
    wash: 'bg-accents-amber/10',
  },
};

/** How Friday and the weekend are drawn: the same as any other day. */
export const CALENDAR_WEEKEND_CLASS = '';

/** The colour of "now" and of "today", which Apple always draws in red. */
export const CALENDAR_TODAY_CLASS = 'text-functional-error';

/** Fill of the today roundel in the month grid. */
export const CALENDAR_TODAY_DOT = 'bg-functional-error text-on-accent';

/** The line across the grid at the current time. */
export const CALENDAR_NOW_CLASS = 'bg-functional-error';

/**
 * A time of day as `HH:MM`, used beside an event's title.
 * @param minutes - Minutes after midnight.
 * @returns The label.
 */
export const clockLabel = (minutes: number): string => {
  const hours = Math.floor(minutes / 60) % 24;
  return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/**
 * What an item says under its title on the grid.
 * @param item - Calendar item.
 * @returns The time line, or an empty string.
 */
export const itemTimeLabel = (item: CalendarItem): string => {
  if (item.startMinutes === null) {
    return '全天';
  }
  const from = clockLabel(item.startMinutes);
  return item.endMinutes === null ? from : `${from} – ${clockLabel(item.endMinutes)}`;
};
