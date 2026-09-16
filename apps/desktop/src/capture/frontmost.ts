/**
 * Who is in front, as far as the shell can tell (`ADR-0012` §5).
 *
 * The shell is the only layer that can answer this: a page cannot see another
 * application, and the chord that opens a capture window is pressed while
 * somebody else is in front. What it answers is deliberately thin — the
 * identity of the application and the title of the window, never the window's
 * contents, never a screenshot, never a log of what the user was doing.
 *
 * Every path here is best effort. A tool that is not installed, a platform
 * without a portable answer, a probe that takes longer than the budget: all of
 * them end in "nothing was learned", which is a capture with no context rather
 * than a capture that fails (`ADR-0012` §5).
 */

import { execFile } from 'node:child_process';
import { isContextWithheld } from './deny.js';

/** What the shell learned about what was in front. */
export interface FrontmostFacts {
  /** Bundle identifier (macOS) or executable name (elsewhere), or `null`. */
  readonly app: string | null;
  /** Window title, or `null` — the title is a bonus on every platform. */
  readonly windowTitle: string | null;
}

/** What a probe answers when it learned nothing. */
export const UNKNOWN_FRONT: FrontmostFacts = { app: null, windowTitle: null };

/**
 * What a probe answers, including whether it was allowed to look at all.
 *
 * The two are different questions and the difference matters: "nothing was
 * learned" is a capture without context, while "the deny list stopped this" is
 * a capture for which nothing may be read *at all* — the clipboard included
 * (`ADR-0012` §5).
 */
export interface FrontmostAnswer {
  readonly facts: FrontmostFacts;
  /** `true` when the deny list refused the look, rather than the probe failing. */
  readonly withheld: boolean;
}

/** The answer a probe gives when it learned nothing, without being stopped. */
const NOTHING: FrontmostAnswer = { facts: UNKNOWN_FRONT, withheld: false };

/** The answer a probe gives when the deny list stopped it. */
const REFUSED: FrontmostAnswer = { facts: UNKNOWN_FRONT, withheld: true };

/**
 * Runs a platform command.
 *
 * Injected so the probes can be tested against the real output shapes without
 * spawning anything, and so a test can simulate a tool that is missing.
 */
export type CommandRunner = (
  command: string,
  args: readonly string[],
) => Promise<string | null>;

/**
 * How long the shell waits for the frontmost application.
 *
 * The box is on screen before this runs, so the only thing at stake is a
 * metadata field: past this, the capture proceeds without it (`ADR-0012` §4).
 */
export const FRONT_BUDGET_MS = 100;

/** Pulls the front application's Apple Event descriptor out of `lsappinfo front`. */
export const parseFrontAsn = (output: string | null): string | null =>
  output?.match(/ASN:[^\s]+/)?.[0] ?? null;

/**
 * Pulls the bundle identifier out of `lsappinfo info -only bundleid`.
 *
 * Two spellings, because `lsappinfo` prints one or the other depending on the
 * macOS version: newer ones answer `bundleID="com.apple.Safari"`, older ones
 * `"CFBundleIdentifier"="com.apple.Safari"`. Only the first was handled, so on a
 * current system every capture — and every activity sample — learned nothing
 * about the application in front while reporting that it had looked. Found by
 * reading the record the shell actually wrote.
 */
export const parseBundleId = (output: string | null): string | null =>
  output?.match(/(?:CFBundleIdentifier|bundleID|bundleIdentifier)"?\s*=\s*"?([^\s"]+)/)?.[1] ?? null;

/** Pulls the active window id out of `xprop -root _NET_ACTIVE_WINDOW`. */
export const parseActiveWindowId = (output: string | null): string | null =>
  output?.match(/0x[0-9a-fA-F]+/)?.[0] ?? null;

/**
 * Pulls the application name out of `xprop -id <window> WM_CLASS`.
 *
 * The property is a pair, `"instance", "class"`, and the class is the one
 * people would recognise — `"Navigator", "firefox"` is Firefox.
 */
export const parseWindowClass = (output: string | null): string | null => {
  const quoted = output?.match(/"([^"]*)"/g) ?? [];
  const last = quoted[quoted.length - 1];
  return last === undefined ? null : last.slice(1, -1);
};

/** Pulls a window title out of an `xprop` line such as `_NET_WM_NAME = "…"`. */
export const parseWindowName = (output: string | null): string | null =>
  output?.match(/=\s*"([\s\S]*)"\s*$/)?.[1] ?? null;

/**
 * Asks macOS who is in front.
 *
 * Two cheap process calls, and no window title: reading a title on macOS means
 * the Accessibility API, which means a permission prompt — and a permission
 * dialog in the middle of a thought is exactly what `ADR-0012` refuses to do.
 *
 * @param run - Command runner.
 * @returns The application, or nothing.
 */
const probeMacos = async (run: CommandRunner): Promise<FrontmostAnswer> => {
  const asn = parseFrontAsn(await run('lsappinfo', ['front']));
  if (asn === null) {
    return NOTHING;
  }

  const app = parseBundleId(await run('lsappinfo', ['info', '-only', 'bundleid', asn]));
  // Judged on identity alone, before anything else would be read.
  return isContextWithheld({ app, windowTitle: null })
    ? REFUSED
    : { facts: { app, windowTitle: null }, withheld: false };
};

/**
 * Asks an X11 window manager who is in front.
 *
 * Three `xprop` calls, each of which may be missing on a machine without the
 * tools installed — in which case the answer is "nothing", which is allowed.
 *
 * @param run - Command runner.
 * @returns The application and its window title, as far as they are available.
 */
const probeX11 = async (run: CommandRunner): Promise<FrontmostAnswer> => {
  const id = parseActiveWindowId(await run('xprop', ['-root', '-notype', '_NET_ACTIVE_WINDOW']));
  if (id === null) {
    return NOTHING;
  }

  const app = parseWindowClass(await run('xprop', ['-id', id, '-notype', 'WM_CLASS']));
  /*
   * The deny list is checked twice on purpose: first on identity, before the
   * title is read at all, and then on the pair. A password manager costs the
   * window manager nothing; a private window is discarded even though its
   * application is allowed.
   */
  if (isContextWithheld({ app, windowTitle: null })) {
    return REFUSED;
  }

  const windowTitle = parseWindowName(
    await run('xprop', ['-id', id, '-notype', '_NET_WM_NAME']),
  );
  return isContextWithheld({ app, windowTitle })
    ? REFUSED
    : { facts: { app, windowTitle }, withheld: false };
};

/** Options accepted by {@link readFrontmost}. */
export interface ReadFrontmostOptions {
  /** Platform to probe; the running one by default. */
  readonly platform?: NodeJS.Platform;
  /** How long to wait before giving up. */
  readonly timeoutMs?: number;
  /** Command runner; the real one by default. */
  readonly run?: CommandRunner;
}

/**
 * Runs a probe within a budget, turning any failure into "nothing was learned".
 * @param work - Probe to run.
 * @param timeoutMs - Budget in milliseconds.
 * @returns What the probe found, or nothing.
 */
const withBudget = async (
  work: Promise<FrontmostAnswer>,
  timeoutMs: number,
): Promise<FrontmostAnswer> => {
  let timer: NodeJS.Timeout | undefined;
  const expiry = new Promise<FrontmostAnswer>((resolve) => {
    timer = setTimeout(() => resolve(NOTHING), timeoutMs);
  });

  try {
    return await Promise.race([work.catch(() => NOTHING), expiry]);
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Runs a platform command and returns its standard output.
 *
 * A command that is missing, slow or unhappy is not an error here: the answer
 * is `null`, and the caller decides what an absent fact means.
 *
 * @param command - Executable.
 * @param args - Arguments.
 * @returns Standard output, or `null`.
 */
export const execCommand: CommandRunner = (command, args) =>
  new Promise((resolve) => {
    execFile(
      command,
      [...args],
      { timeout: FRONT_BUDGET_MS, encoding: 'utf8' },
      (error, stdout) => resolve(error === null ? stdout : null),
    );
  });

/**
 * Learns what is in front, within a budget the user never notices.
 *
 * Windows is deliberately absent rather than approximated: its answer needs a
 * native call, a PowerShell round trip costs more than the whole budget
 * (`ADR-0012` §5), and a metadata field that appears seconds later is worth
 * less than one that never appears.
 *
 * @param options - Platform, budget and runner overrides.
 * @returns The application and window title, as far as they are available.
 */
export const readFrontmost = async (
  options: ReadFrontmostOptions = {},
): Promise<FrontmostAnswer> => {
  const platform = options.platform ?? process.platform;
  const timeoutMs = options.timeoutMs ?? FRONT_BUDGET_MS;
  const run = options.run ?? execCommand;

  if (platform === 'darwin') {
    return withBudget(probeMacos(run), timeoutMs);
  }
  if (platform === 'linux') {
    return withBudget(probeX11(run), timeoutMs);
  }
  return NOTHING;
};
