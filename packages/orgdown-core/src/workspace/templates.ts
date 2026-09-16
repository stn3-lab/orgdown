/**
 * Templates that live in the workspace (`F-OE-011`).
 *
 * A template is an ordinary Org file under `.orgdown/templates/`, next to the
 * notes rather than among them: it is a shape to write into, not knowledge that
 * was written. Being a file is the point — it can be opened, edited and copied
 * in Emacs, it travels with the workspace, and deleting one costs nothing but
 * the shape (`ADR-0002`, `ADR-0019`).
 *
 * Placeholders are Org's own `%<…>` spelling, expanded **when the template is
 * inserted** and never stored expanded. Only the codes below are understood;
 * anything else stays exactly as it was written, so a template that talks about
 * percentages survives being used.
 */

/** Workspace-relative directory the templates live in. */
export const TEMPLATE_DIRECTORY = '.orgdown/templates';

/** Extension a template file must carry to be one. */
const TEMPLATE_EXTENSION = '.org';

/**
 * Characters a template name may not contain.
 *
 * A name becomes a file name, so it may not be a path: `/` and `\` would put a
 * template somewhere the picker does not read, and a leading dot would hide it
 * from a person looking at the folder.
 */
const ILLEGAL_IN_NAME = /[/\\:*?"<>|]/g;

/**
 * Turns what a user typed into a template name.
 *
 * @param name - Name as typed.
 * @returns The name to store it under, or `''` when nothing usable is left.
 */
export const templateNameOf = (name: string): string => {
  const cleaned = name.replace(ILLEGAL_IN_NAME, '-').replace(/\s+/g, ' ').trim();
  return cleaned === '.' || cleaned === '..' ? '' : cleaned;
};

/**
 * The workspace-relative path a template is stored at.
 * @param name - Name as typed.
 * @returns The path, or `null` when the name is unusable.
 */
export const templatePath = (name: string): string | null => {
  const cleaned = templateNameOf(name);
  return cleaned === '' ? null : `${TEMPLATE_DIRECTORY}/${cleaned}${TEMPLATE_EXTENSION}`;
};

/**
 * Reads the name back out of a template's path.
 *
 * Nested files are not templates: the picker reads one directory, so a file in
 * a subdirectory is something the user put there deliberately and is left
 * alone.
 *
 * @param path - Workspace-relative path.
 * @returns The name, or `null` when the path is not a template.
 */
export const templateNameFromPath = (path: string): string | null => {
  const prefix = `${TEMPLATE_DIRECTORY}/`;
  if (!path.startsWith(prefix) || !path.toLowerCase().endsWith(TEMPLATE_EXTENSION)) {
    return null;
  }

  const name = path.slice(prefix.length, -TEMPLATE_EXTENSION.length);
  return name === '' || name.includes('/') ? null : name;
};

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Day of the year, counting from one.
 * @param date - The day.
 * @returns `1`-based day number.
 */
const dayOfYear = (date: Date): number =>
  Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), 0, 1)) /
      86_400_000,
  ) + 1;

/**
 * ISO 8601 week number.
 *
 * Computed from the Thursday of the week, which is what makes the first week of
 * a year the one with the Thursday in it — the rule the journal's weekly files
 * already follow.
 *
 * @param date - The day.
 * @returns Week number, `1`–`53`.
 */
const isoWeek = (date: Date): number => {
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  // Monday is the first day of an ISO week; `getUTCDay` starts at Sunday.
  thursday.setUTCDate(thursday.getUTCDate() - ((thursday.getUTCDay() + 6) % 7) + 3);

  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  firstThursday.setUTCDate(
    firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3,
  );

  return 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
};

/**
 * The value of one strftime code, or `null` when it is not one we know.
 * @param code - Letter after `%`.
 * @param date - The moment to describe.
 * @returns The replacement, or `null` to leave the code alone.
 */
const valueOfCode = (code: string, date: Date): string | null => {
  switch (code) {
    case 'Y':
      return String(date.getFullYear());
    case 'm':
      return pad(date.getMonth() + 1);
    case 'd':
      return pad(date.getDate());
    case 'H':
      return pad(date.getHours());
    case 'M':
      return pad(date.getMinutes());
    case 'S':
      return pad(date.getSeconds());
    case 'a':
      return WEEKDAY_SHORT[date.getDay()] ?? '';
    case 'A':
      return WEEKDAY_LONG[date.getDay()] ?? '';
    case 'b':
      return MONTH_SHORT[date.getMonth()] ?? '';
    case 'B':
      return MONTH_LONG[date.getMonth()] ?? '';
    case 'j':
      return pad(dayOfYear(date), 3);
    case 'V':
      return pad(isoWeek(date));
    case 'u':
      // ISO weekday: Monday is 1, Sunday is 7.
      return String(((date.getDay() + 6) % 7) + 1);
    case '%':
      return '%';
    default:
      return null;
  }
};

/** Matches Org's placeholder: `%<…>`. */
const PLACEHOLDER = /%<([^>]*)>/g;

/** Matches one code inside a placeholder. */
const CODE = /%([A-Za-z%])/g;

/**
 * Matches a blank a template asks for: `%^{…}` (`ADR-0195`).
 *
 * Org's own spelling, from `org-capture-templates` — the same language the date
 * codes above come from (`ADR-0019`). What the braces contain is decided after
 * the match, because Org reads three different things there.
 */
const BLANK = /%\^\{([^{}]*)\}/gu;

/** One blank in a template: a question, and the answer it falls back to. */
export interface TemplateBlank {
  /**
   * Position among the blanks, in the order they appear.
   *
   * A question written twice is **asked twice**, which is what Org does
   * (measured on 9.8.7): the two answers may differ, and a template that could
   * not say that would be a different template. The dialog shows them all at
   * once, so twice is a field, not an interruption.
   */
  readonly index: number;
  /** The question, as written before the `|`. */
  readonly question: string;
  /** What an empty answer means, or `null` when the template wrote none. */
  readonly default: string | null;
  /**
   * What Org would offer as completions, or `[]`.
   *
   * Never the default: measured on Org 9.8.7, `%^{选项|甲|乙}` calls the reader
   * with `def` `"甲"` and `collection` `("乙")` — the first value is the answer
   * an empty field means, and the rest are what you may pick instead
   * (`ADR-0247`). `require-match` is nil, so this is an offer and not a
   * restriction: a studio template that wants a fourth studio is not a mistake.
   */
  readonly options: readonly string[];
}

/**
 * Reads what a `%^{…}` asks for, or `null` when it is not a blank we read.
 *
 * Org reads three shapes here, and this application reads all of them:
 *
 * * `%^{question}` — ask;
 * * `%^{question|default}` — ask, and an empty answer means the default
 *   (measured: Org passes it to the reader as the default);
 * * `%^{question|first|second|…}` — **a default and a completion list**: the
 *   reader is called with `def` = the first value and `collection` = the rest
 *   (`ADR-0247`, measured on Emacs 31.1 / Org 9.8.7 — this used to be read as
 *   "not a default at all", which the measurement contradicts).
 *
 * @param inside - What stood between the braces.
 * @returns The question, its default and its completions, or `null`.
 */
const blankOf = (
  inside: string,
): { readonly question: string; readonly default: string | null; readonly options: readonly string[] } | null => {
  const parts = inside.split('|');
  const question = (parts[0] as string).trim();
  if (question === '') {
    return null;
  }
  if (parts.length === 1) {
    return { question, default: null, options: [] };
  }
  /* An empty candidate is not a candidate; an empty default is still a default. */
  return {
    question,
    default: parts[1] as string,
    options: parts.slice(2).filter((option) => option.trim() !== ''),
  };
};

/**
 * The blanks a template asks for, in the order a reader meets them.
 *
 * @param text - Template contents.
 * @returns One entry per blank; `[]` for a template that asks nothing.
 */
export const readTemplateBlanks = (text: string): readonly TemplateBlank[] => {
  const blanks: TemplateBlank[] = [];
  for (const match of text.matchAll(BLANK)) {
    const blank = blankOf(match[1] as string);
    if (blank !== null) {
      blanks.push({ index: blanks.length, ...blank });
    }
  }
  return blanks;
};

/**
 * Expands the placeholders in a template.
 *
 * Two languages, in this order: the **date codes** (`%<…>`, `ADR-0019`) are
 * expanded first, and then each blank is replaced by its answer. An answer is
 * taken **literally** — a name that happens to contain `%<…>` is the name
 * somebody typed, not a second thing to expand.
 *
 * What an unanswered blank becomes is the one rule worth stating: with an answer
 * (even the empty string) the template's own default decides; with **no answer
 * at all** — a caller that did not ask — the default is used when the template
 * wrote one, and otherwise the blank stays as written. Leaving it visible is the
 * same choice the date codes make: a shape nobody filled in should look like
 * one.
 *
 * @param text - Template contents.
 * @param options - Clock, and the answers collected for its blanks.
 * @returns The text with every known placeholder replaced.
 */
export const expandTemplate = (
  text: string,
  options: { readonly now?: Date; readonly answers?: readonly string[] } = {},
): string => {
  const now = options.now ?? new Date();
  const answers = options.answers ?? [];

  const dated = text.replace(PLACEHOLDER, (whole: string, pattern: string): string => {
    const expanded = pattern.replace(CODE, (code: string, letter: string): string => {
      const value = valueOfCode(letter, now);
      return value === null ? code : value;
    });

    // Nothing inside was a code we know, so this was not a placeholder: the
    // text keeps its brackets rather than being quietly eaten.
    return expanded === pattern ? whole : expanded;
  });

  let blank = -1;
  return dated.replace(BLANK, (whole: string, inside: string): string => {
    if (blankOf(inside) === null) {
      return whole;
    }
    blank += 1;
    const answer = answers[blank];
    const parsed = blankOf(inside) as { readonly default: string | null };
    if (answer === undefined) {
      return parsed.default ?? whole;
    }
    return answer.trim() === '' ? (parsed.default ?? '') : answer;
  });
};
