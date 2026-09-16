/**
 * The one workspace setting that decides where text lands.
 *
 * The workspace configuration is a document with several fields, owned by the
 * application. This module holds the two facts about it that more than one
 * writer needs — where the file lives, and which journal granularity it names —
 * so the application, the desktop shell and the bridge cannot disagree about
 * either. Reading the whole document in three places would be three validators
 * to keep in step (`ADR-0002`, `ADR-0007`).
 */

import {
  DEFAULT_JOURNAL_GRANULARITY,
  isJournalGranularity,
  type JournalGranularity,
} from '../journal/paths.ts';

/** Workspace-relative path of the configuration file. */
export const SETTINGS_FILE = '.orgdown/config.json';

/**
 * The global capture chords the desktop shell registers (`ADR-0012` §7).
 *
 * They live in the workspace's configuration rather than in the application's,
 * because a chord is a habit tied to how someone writes: the choice travels
 * with the notes to the next machine, and a workspace that prefers different
 * keys does not have to remember that per device.
 */
export interface CaptureShortcuts {
  /** Chord that captures from scratch, inferring nothing. */
  readonly blank: string;
  /** Chord that captures what is in front, recording where it came from. */
  readonly context: string;
}

/**
 * The two capture intentions (`ADR-0012` §3).
 *
 * Shared vocabulary rather than two private constants: the shell writes these
 * words into the window's address, the window asks which one it is over the
 * bridge, and the chords are named after them. A typo in one place would be a
 * capture that opens the wrong box.
 */
export type CaptureMode = 'blank' | 'context';

/** Chords used until the workspace names its own. */
export const DEFAULT_CAPTURE_SHORTCUTS: CaptureShortcuts = {
  blank: 'CommandOrControl+Shift+I',
  context: 'CommandOrControl+Shift+S',
};

/**
 * Modifiers, spelled the way Electron spells them.
 *
 * The list is checked rather than the string trusted: a chord is registered
 * with the operating system, and one the platform does not understand fails at
 * the moment the user presses it, where nobody is looking.
 */
const MODIFIER_PATTERN = /^(?:CommandOrControl|CmdOrCtrl|Command|Cmd|Control|Ctrl|Alt|Option|AltGr|Shift|Super|Meta)$/;

/** Function keys, which are usable as a chord on their own. */
const FUNCTION_KEY_PATTERN = /^F(?:[1-9]|1\d|2[0-4])$/;

/**
 * Reports whether a string is usable as a global chord.
 *
 * A bare character is refused: registering `I` globally would take that key
 * away from every application on the machine, and no user who typed it into a
 * settings field meant that. A modifier is therefore required, unless the key
 * is a function key — which is what function keys are for.
 *
 * @param value - Candidate chord.
 * @returns `true` when the shell may hand it to the operating system.
 */
export const isCaptureShortcut = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }

  const parts = value.trim().split('+');
  if (value.trim() === '' || parts.some((part) => part.trim() === '')) {
    return false;
  }
  if (parts.length === 1) {
    return FUNCTION_KEY_PATTERN.test(parts[0] ?? '');
  }

  const key = parts[parts.length - 1] ?? '';
  const modifiers = parts.slice(0, -1);
  return (
    key.trim() !== '' &&
    modifiers.every((modifier) => MODIFIER_PATTERN.test(modifier)) &&
    new Set(modifiers).size === modifiers.length
  );
};

/**
 * Reads the capture chords out of a configuration document.
 *
 * Each chord falls back on its own: a typo in one must not cost the user the
 * other, and a capture that cannot be triggered at all is worse than one
 * triggered by the default keys.
 *
 * @param text - Raw configuration contents, or `null` when there is no file.
 * @returns The chords to register.
 */
export const readCaptureShortcuts = (text: string | null): CaptureShortcuts => {
  if (text === null) {
    return DEFAULT_CAPTURE_SHORTCUTS;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return DEFAULT_CAPTURE_SHORTCUTS;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return DEFAULT_CAPTURE_SHORTCUTS;
  }

  const raw = (parsed as { readonly captureShortcuts?: unknown }).captureShortcuts;
  if (typeof raw !== 'object' || raw === null) {
    return DEFAULT_CAPTURE_SHORTCUTS;
  }

  const record = raw as { readonly blank?: unknown; readonly context?: unknown };
  return {
    blank: isCaptureShortcut(record.blank) ? record.blank.trim() : DEFAULT_CAPTURE_SHORTCUTS.blank,
    context: isCaptureShortcut(record.context)
      ? record.context.trim()
      : DEFAULT_CAPTURE_SHORTCUTS.context,
  };
};

/**
 * Reads whether a capture may record what was in front (`F-CI-004` AC5).
 *
 * On by default, because the whole point of the context chord is that the
 * surroundings are recorded — but it is a switch, and turning it off has a
 * visible consequence rather than a hidden one: the shell releases that chord
 * entirely, so there is no key that could record the application that happened
 * to be in front (`ADR-0012` §7). Switching it back on is what brings the key
 * back. The in-application chord is not governed here: it records the entry a
 * selection came from, which is the user's own workspace.
 *
 * @param text - Raw configuration contents, or `null` when there is no file.
 * @returns `false` only when the workspace turned it off explicitly.
 */
export const readContextCapture = (text: string | null): boolean => {
  if (text === null) {
    return true;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return true;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return true;
  }

  const value = (parsed as { readonly contextCapture?: unknown }).contextCapture;
  return typeof value === 'boolean' ? value : true;
};

/**
 * Reads whether this workspace records what the machine was showing
 * (`F-TPM-007` US4, `ADR-0152`).
 *
 * **Off unless asked for**, and the difference from {@link readContextCapture} is
 * the difference between an act and a habit: capturing records what was in front
 * at the moment somebody pressed a key, while recording does it all day without
 * anybody there. A workspace that has never been asked records nothing at all —
 * the shell does not even sample and throw away, because "we looked and did not
 * write" is a promise nobody can check.
 *
 * @param text - Raw configuration contents, or `null` when there is no file.
 * @returns `true` only when the workspace asked for it explicitly.
 */
export const readActivityCapture = (text: string | null): boolean => {
  if (text === null) {
    return false;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return false;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return false;
  }

  const value = (parsed as { readonly activityCapture?: unknown }).activityCapture;
  return value === true;
};

/**
 * The speech-to-text program this workspace names (`F-CI-005`, `ADR-0164`).
 *
 * A **choice**, not a credential: the program is one the user already has, it
 * runs on this machine, and nothing is uploaded — which is why it can live in a
 * file that travels with the notes. The trade that buys is stated in the record:
 * a workspace synced to a machine that has no such program fails with the
 * command named, which is a diagnosis rather than a mystery.
 *
 * It is read here rather than in the bridge alone because two writers need the
 * same answer: the application offers the fields, and the bridge runs what they
 * name (`ADR-0002`'s rule about one reader per fact).
 */
export interface TranscriberChoice {
  /** Executable, as the user typed it — a name on `PATH` or a path. */
  readonly command: string;
  /**
   * The arguments, as one line, with `{file}` standing for the recording's path.
   *
   * One line rather than a list because it is one field in a settings dialog,
   * and `transcriberArgs` is where "how a line becomes argv" is decided — for
   * this and for the environment variable, which spells the same thing.
   */
  readonly args: string;
}

/**
 * Reads the transcriber out of a configuration document.
 *
 * Absent, malformed, or missing its command means **nothing is configured**,
 * which is not the same as "run something": a speech-to-text program guessed at
 * fails in a way nobody can see (`ADR-0012` §6's stance for agents).
 *
 * @param text - Raw configuration contents, or `null` when there is no file.
 * @returns The choice, or `null` when the workspace names none.
 */
export const readTranscriberChoice = (text: string | null): TranscriberChoice | null => {
  if (text === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const value = (parsed as { readonly transcriber?: unknown }).transcriber;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const { command, args } = value as { readonly command?: unknown; readonly args?: unknown };
  if (typeof command !== 'string' || command.trim() === '') {
    return null;
  }
  return { command: command.trim(), args: typeof args === 'string' ? args.trim() : '' };
};

/**
 * Splits an argument line into argv.
 *
 * Whitespace, which is what the environment variable has always done and what a
 * one-line field in a dialog can honestly promise: a path with a space in it has
 * to be quoted, and quoting is the shell's rule rather than one invented here.
 * An empty line means no arguments at all.
 *
 * @param args - The argument line.
 * @returns The arguments, in order.
 */
export const transcriberArgs = (args: string): readonly string[] =>
  args.trim() === '' ? [] : args.trim().split(/\s+/u);

/**
 * Reads the journal granularity out of a configuration document.
 *
 * A missing, malformed or unreadable configuration is not an error: settings
 * are recoverable, the user's text is not, and a capture must still land
 * somewhere sensible.
 *
 * @param text - Raw configuration contents, or `null` when there is no file.
 * @returns The configured granularity, or the default.
 */
export const readJournalGranularity = (text: string | null): JournalGranularity => {
  if (text === null) {
    return DEFAULT_JOURNAL_GRANULARITY;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return DEFAULT_JOURNAL_GRANULARITY;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return DEFAULT_JOURNAL_GRANULARITY;
  }

  const value = (parsed as { readonly journalGranularity?: unknown }).journalGranularity;
  return isJournalGranularity(value) ? value : DEFAULT_JOURNAL_GRANULARITY;
};
