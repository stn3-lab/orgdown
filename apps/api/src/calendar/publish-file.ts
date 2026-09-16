/**
 * The file that decides whether the calendar is published (`ADR-0037` §4).
 *
 * The switch has to be somewhere a person can reach without editing an
 * environment variable — a packaged application cannot ask anybody to do that —
 * and it has to be somewhere the *service* can read, because the service is what
 * serves the feed. Both point at the same place: a small file beside the
 * workspace, `.orgdown/calendar.json`, written by the service and read by it on
 * every request.
 *
 * Why a file of its own rather than a key in `.orgdown/config.json`: that file is
 * the application's, and the application writes it whole
 * (`writeWorkspaceSettings` emits a fixed shape). A key the application does not
 * know about would survive until the next time somebody flipped a theme, which
 * is the worst kind of bug — a setting that quietly turns itself off. Everything
 * the service owns lives in a file of its own, the way `.orgdown/my-day.json`
 * and `.orgdown/seed.json` do.
 *
 * The token is the secret, so the file is written `0600`: readable by the person
 * who owns the workspace and by nobody else on the machine.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { resolveNetworkLan, writeNetworkLan } from '../network.ts';
import { generateToken } from '../token.ts';

/** Where the publishing switch lives, relative to the workspace. */
export const CALENDAR_SETTINGS_FILE = '.orgdown/calendar.json';

/** What the file holds. */
interface CalendarPublishFile {
  readonly version: 1;
  /** The token that makes the addresses unguessable, or `null` when off. */
  readonly token: string | null;
  /**
   * Whether the feeds may answer a request that arrived over the LAN.
   *
   * Off unless asked for. When it is on, the service binds to every interface
   * and a **read-only feed** may be reached by its network address — the address
   * an iPhone needs — while every other route stays loopback-only
   * (`ADR-0037` §4).
   */
  readonly lan: boolean;
}

/**
 * Makes a token.
 *
 * Sixteen random bytes, written as hex: an address a person can read out loud,
 * and long enough that guessing one is not a thing that happens. Not a UUID,
 * because this is a secret rather than an identifier — the point is the entropy,
 * not the shape.
 *
 * @returns A fresh token.
 */
export const generatePublishToken = generateToken;

/**
 * Reads the publishing token.
 *
 * A missing file, a file somebody edited by hand, or a file with no token all
 * answer `null` — which means publishing is off. A broken settings file must
 * never be the reason a service crashes, and it must never be read as "on".
 *
 * @param workspace - Workspace root, or `null` when there is none.
 * @returns The token, or `null`.
 */
export const readPublishToken = async (workspace: string | null): Promise<string | null> => {
  return (await readCalendarPublishFile(workspace)).token;
};

/**
 * Reads the publishing file: the token and the LAN switch.
 *
 * A missing file, a file somebody edited by hand, or a file with no token all
 * answer "off" — publishing off, and LAN off. A broken settings file must never
 * be the reason a service crashes, and it must never be read as "on".
 *
 * @param workspace - Workspace root, or `null` when there is none.
 * @returns What the file says, with both answers defaulting to off.
 */
export const readCalendarPublishFile = async (
  workspace: string | null,
): Promise<{ readonly token: string | null; readonly lan: boolean }> => {
  if (workspace === null) {
    return { token: null, lan: false };
  }
  try {
    const text = await readFile(join(workspace, CALENDAR_SETTINGS_FILE), 'utf8');
    const parsed = JSON.parse(text) as { readonly token?: unknown; readonly lan?: unknown };
    return {
      token:
        typeof parsed.token === 'string' && parsed.token.trim() !== ''
          ? parsed.token.trim()
          : null,
      lan: parsed.lan === true,
    };
  } catch {
    return { token: null, lan: false };
  }
};

/**
 * Writes the publishing file.
 *
 * Both answers are written together, because they are one decision: the token
 * makes the addresses unguessable and the switch decides who may reach them.
 *
 * @param workspace - Workspace root.
 * @param settings - The token to keep (`null` turns publishing off) and whether
 *   the LAN may reach the feeds.
 */
export const writeCalendarPublishFile = async (
  workspace: string,
  settings: { readonly token: string | null; readonly lan: boolean },
): Promise<void> => {
  const path = join(workspace, CALENDAR_SETTINGS_FILE);
  await mkdir(dirname(path), { recursive: true });
  const contents: CalendarPublishFile = { version: 1, token: settings.token, lan: settings.lan };
  await writeFile(path, `${JSON.stringify(contents, null, 2)}\n`, {
    encoding: 'utf8',
    // The token is the secret: whoever can read this file can read the calendar.
    mode: 0o600,
  });
  /*
   * The switch is one fact about the workspace, so it is written where every
   * published page reads it (`ADR-0050`). This file keeps its own copy for a
   * service older than that decision, and the two are written together so they
   * cannot disagree.
   */
  await writeNetworkLan(workspace, settings.lan);
};

/**
 * Writes the token, leaving the LAN switch as it was found.
 *
 * The switch is about who may reach the feeds and the token is about whether
 * they exist; turning one off must not quietly turn the other on.
 *
 * @param workspace - Workspace root.
 * @param token - The token to keep, or `null` to turn publishing off.
 */
export const writePublishToken = async (
  workspace: string,
  token: string | null,
): Promise<void> => {
  const current = await readCalendarPublishFile(workspace);
  await writeCalendarPublishFile(workspace, { token, lan: current.lan });
};

/**
 * The token in force: the environment's if it named one, the workspace's
 * otherwise.
 *
 * The environment wins because it is the deliberate override — a terminal, a
 * script, a service somebody started by hand — and because a feed that ignored
 * it would be answering an address its operator did not set.
 *
 * @param workspace - Workspace root, or `null`.
 * @param fromEnvironment - `ORGDOWN_CALENDAR_TOKEN`, or `null`.
 * @returns The token, or `null` when publishing is off.
 */
export const resolvePublishToken = async (
  workspace: string | null,
  fromEnvironment: string | null,
): Promise<string | null> => fromEnvironment ?? (await readPublishToken(workspace));

/**
 * Whether the LAN may reach the feeds: the environment's answer if it gave one,
 * the workspace's otherwise.
 *
 * @param workspace - Workspace root, or `null`.
 * @param fromEnvironment - `ORGDOWN_CALENDAR_LAN`, or `null`.
 * @returns `true` when the feeds may be reached over the network.
 */
export const resolveCalendarLan = async (
  workspace: string | null,
  fromEnvironment: boolean | null,
): Promise<boolean> =>
  resolveNetworkLan(workspace, fromEnvironment, async () => {
    // Where the switch lived before it belonged to the workspace (`ADR-0050`).
    return (await readCalendarPublishFile(workspace)).lan;
  });

/**
 * Where the token in force came from, so the interface can explain what it can
 * and cannot change.
 *
 * @param workspace - Workspace root, or `null`.
 * @param fromEnvironment - `ORGDOWN_CALENDAR_TOKEN`, or `null`.
 * @returns `env`, `workspace` or `off`.
 */
export const publishTokenSource = async (
  workspace: string | null,
  fromEnvironment: string | null,
): Promise<'env' | 'workspace' | 'off'> => {
  if (fromEnvironment !== null) {
    return 'env';
  }
  return (await readPublishToken(workspace)) === null ? 'off' : 'workspace';
};
