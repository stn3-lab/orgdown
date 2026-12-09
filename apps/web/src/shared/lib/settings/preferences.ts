/**
 * Small, typed answers to "how should this workspace behave?".
 *
 * Every setting here is validated on the way in, because the configuration file
 * is ordinary text a person may edit: an unknown value falls back to the default
 * instead of becoming a truthy string that changes a surface for a reason nobody
 * can see. The values are grouped by what they decide — how Org reads, how media
 * previews, how lists sort, what the calendar draws — rather than one file per
 * constant.
 */

/**
 * How Org's syntax is drawn while the text is being edited.
 *
 * `live` is Obsidian's *Live Preview*: the text is drawn as writing, and the
 * syntax of an element comes back while the caret is inside that element.
 * `line` is the Typora-shaped alternative: the caret's whole line is the source
 * and every other line is drawn. `source` shows every character all of the time.
 * The choice lives with the workspace because it is a reading habit, like the
 * journal's grouping — not a property of the machine
 * (`docs/design/obsidian-alignment.md`).
 */
export type EditorMode = 'live' | 'line' | 'source';

/** The modes, in the order the settings offer them. */
export const EDITOR_MODES: readonly EditorMode[] = ['live', 'line', 'source'];

/**
 * Live preview, because it is what the product is designed around: a note reads
 * as writing, and the file is one caret move away.
 */
export const DEFAULT_EDITOR_MODE: EditorMode = 'live';

/**
 * Whether a value from a settings file is a mode we understand.
 * @param value - Raw value.
 * @returns `true` when it is a mode.
 */
export const isEditorMode = (value: unknown): value is EditorMode =>
  typeof value === 'string' && (EDITOR_MODES as readonly string[]).includes(value);

/**
 * How an embedded video is drawn before anybody asks for it (`F-OE-006` AC9).
 *
 * `card` is the shape this build shipped (`ADR-0095`): a summary with a play
 * control, and **nothing is fetched until it is pressed** — no frame, no
 * thumbnail, no title. `inline` draws the player itself, which means the page
 * asks the provider for it as soon as the document is on screen.
 *
 * The choice is the reader's and it lives with the workspace, because what it
 * trades is theirs: a note full of videos that keep their players ready is
 * convenient and it is also a page that contacts several sites the moment it
 * opens.
 */
export type PreviewMode = 'card' | 'inline';

/** The modes, in the order the settings offer them. */
export const PREVIEW_MODES: readonly PreviewMode[] = ['card', 'inline'];

/**
 * The card, because it is what a local-first workspace should do by default:
 * nothing leaves the machine until the reader says so (`ADR-0002`, `ADR-0036`).
 */
export const DEFAULT_PREVIEW_MODE: PreviewMode = 'card';

/**
 * Whether a value from a settings file is a mode we understand.
 * @param value - Raw value.
 * @returns `true` when it is a mode.
 */
export const isPreviewMode = (value: unknown): value is PreviewMode =>
  typeof value === 'string' && (PREVIEW_MODES as readonly string[]).includes(value);

/**
 * How the note list is ordered (`F-OE-005`).
 *
 * A workspace setting like the list's layout, and kept here for the same
 * reason: it is a reading habit, so it travels with the notes rather than with
 * the browser.
 */

/** How the notes list is ordered. */
export type NotesSort = 'title' | 'recent';

/** Every order, for validation and for the control that switches between them. */
export const NOTES_SORTS: readonly NotesSort[] = ['title', 'recent'];

/**
 * Narrows a value to an order.
 * @param value - Candidate from a configuration file.
 * @returns `true` when it is one of the orders.
 */
export const isNotesSort = (value: unknown): value is NotesSort =>
  typeof value === 'string' && (NOTES_SORTS as readonly string[]).includes(value);

/**
 * Whether the writing surface draws values as shapes (`ADR-0257`).
 *
 * `editorMode` answers how much of the *file* is on screen while writing
 * (`ADR-0044`): `source` shows every character, `live` draws what the punctuation
 * meant. This setting is the next question in the same family, and it is a
 * setting of its own because it trades something different: a `TODO`, a
 * `[#A]`, a `:tag:` and a `<2026-09-21 Mon>` are **values** rather than
 * punctuation, and the mode that hides them is the mode that decides the reader
 * may not see the file's own spelling of them.
 *
 * Off is the default, and it is the same line `ADR-0044` §3 drew: what can be
 * left out without losing anything is punctuation; a value is information, and a
 * surface that quietly redraws it is a surface that lies. Turning it on asks for
 * the reader's view while writing — the shapes the reading surface has drawn
 * since `ADR-0057`/`ADR-0058` — and the source still comes back the moment the
 * caret enters the element.
 *
 * It lives with the workspace rather than the machine, like the editing mode
 * itself: it is a reading habit, and habits travel with the notes.
 */

/**
 * The file's own spelling, because values are information (`ADR-0044` §3).
 */
export const DEFAULT_RENDER_VALUES = false;

/**
 * Whether a value from a settings file is an answer we understand.
 *
 * A reader rather than a cast, so that a `renderValues: "yes"` written by hand
 * falls back to the default instead of becoming a truthy string that turns the
 * mode on for a reason nobody can see.
 *
 * @param value - Raw value from `.orgdown/config.json`.
 * @returns `true` when it is a boolean.
 */
export const isRenderValues = (value: unknown): value is boolean => typeof value === 'boolean';

/**
 * Which sources the calendar draws (`F-OI-006`).
 *
 * The four things a day holds — plans, promises, appointments and recorded time
 * — are the calendar's "calendars": the source list can switch each on and off,
 * and the choice is kept with the workspace, because it is a way of looking at
 * *these* notes rather than a preference of the machine.
 *
 * The keys live here rather than in the calendar feature because a setting is
 * read by the settings module before any component exists; the labels and
 * colours belong to the calendar and stay there.
 */

/** One source a calendar can draw. */
export type CalendarSourceKey = 'planned' | 'deadline' | 'event' | 'recorded';

/** Every source, in the order the list shows them. */
export const CALENDAR_SOURCE_KEYS: readonly CalendarSourceKey[] = [
  'planned',
  'deadline',
  'event',
  'recorded',
];

/**
 * Whether a value names a source.
 * @param value - Candidate value.
 * @returns `true` when it is one of them.
 */
export const isCalendarSource = (value: unknown): value is CalendarSourceKey =>
  typeof value === 'string' && (CALENDAR_SOURCE_KEYS as readonly string[]).includes(value);

/**
 * Reads the sources a workspace says it draws.
 *
 * An entry that is not a source is dropped, and a list that saves nothing at all
 * falls back to *all* of them: a calendar that drew nothing because a
 * configuration file was hand-edited would look like a broken calendar rather
 * than like a choice.
 *
 * @param value - The raw `calendarSources` field.
 * @returns The sources to draw.
 */
export const parseCalendarSources = (value: unknown): readonly CalendarSourceKey[] => {
  if (!Array.isArray(value)) {
    return CALENDAR_SOURCE_KEYS;
  }
  const kept = value.filter(isCalendarSource);
  return kept.length === 0 ? CALENDAR_SOURCE_KEYS : kept;
};

/** The merge windows the settings surface offers, in minutes. */
export const JOURNAL_MOMENT_WINDOW_OPTIONS = [5, 10, 15, 20, 30] as const;

/** A supported merge window. */
export type JournalMomentWindowMinutes =
  (typeof JOURNAL_MOMENT_WINDOW_OPTIONS)[number];

/** Records written this close together read as one moment by default. */
export const DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES: JournalMomentWindowMinutes = 10;

/**
 * Reads the journal's moment merge window.
 *
 * A value outside the offered choices is ignored rather than clamped: silently
 * turning a corrupt setting into a different interval would make the timeline
 * group records for a reason the reader never chose.
 *
 * @param value - Raw persisted value.
 * @returns A supported window, or the default.
 */
export const parseJournalMomentWindowMinutes = (
  value: unknown,
): JournalMomentWindowMinutes =>
  typeof value === 'number' &&
  (JOURNAL_MOMENT_WINDOW_OPTIONS as readonly number[]).includes(value)
    ? (value as JournalMomentWindowMinutes)
    : DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES;

/**
 * How far ahead a deadline is counted down (`F-TPM-001`).
 *
 * The number is a workspace setting, and the task list is what reads it, so it
 * lives here rather than in the feature: settings are read before any view
 * exists, and a shared module may not reach into a feature for a constant.
 */

/**
 * The default, which is Org's own `org-deadline-warning-days`.
 *
 * Fourteen days: a promise inside two weeks is close enough to say how close,
 * and one beyond it is a date. The product model cites Org for exactly this
 * (R5), so the number a user gets without choosing is the number Emacs gives
 * them.
 */
export const DEFAULT_DEADLINE_WARNING_DAYS = 14;

/** The furthest a workspace may push the window, so it stays a window. */
export const MAX_DEADLINE_WARNING_DAYS = 60;

/**
 * Clamps a warning window somebody typed into a settings file.
 *
 * `0` is a real answer — "do not count down" — and anything that is not a number
 * falls back to the default rather than to silence: a corrupt settings file must
 * not quietly change what the list says about somebody's promises.
 *
 * @param value - Candidate number of days.
 * @returns A whole number of days within range, or the default.
 */
export const parseDeadlineWarningDays = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_DEADLINE_WARNING_DAYS, Math.max(0, Math.round(value)))
    : DEFAULT_DEADLINE_WARNING_DAYS;
