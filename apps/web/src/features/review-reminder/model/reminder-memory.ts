import type { StoragePort } from '@/shared/lib/storage';

/**
 * What the application has already said out loud (`F-LR-003`, `ADR-0165`).
 *
 * A nudge used to be remembered **in memory, for one session** — so closing the
 * window and opening it again on the same evening asked the same question again,
 * and a due evening nobody was at the computer for was never mentioned at all.
 *
 * Beside the workspace rather than in it, like every file of this kind
 * (`ADR-0158`'s suggestions, `ADR-0164`'s transcriber choice, `ADR-0136`'s
 * `last-run`): **being reminded is not a fact about the notes**, and deleting
 * this file loses no word the user wrote (`ADR-0002`) — the worst it costs is one
 * nudge said twice, or one missed evening nobody mentions.
 */
export const REMINDERS_FILE = '.orgdown/reminders.json';

/** One kind of nudge, which is what "already said" is remembered per. */
export type ReminderKind = 'review';

/** What has been said already, by kind. */
export type ReminderMemory = Readonly<Partial<Record<ReminderKind, string>>>;

/**
 * Reads what has already been said.
 *
 * Tolerant, like every derived file here: no file, a file somebody broke by
 * hand, or a value that is not a date all read as "nothing has been said", which
 * costs at most one repeated nudge.
 *
 * @param storage - Workspace carrier.
 * @returns The occurrence last offered per kind, where there is one.
 */
export const readReminderMemory = async (storage: StoragePort): Promise<ReminderMemory> => {
  const asked = await readAsked(storage);
  return asked.review === undefined ? {} : { review: asked.review };
};

/**
 * Remembers that one kind of nudge has been offered.
 *
 * Written when the nudge is **shown**, not when it is dismissed: whether a notice
 * that was on screen was read is not something this application can know, and
 * pretending otherwise is how a reminder turns into a pest.
 *
 * Other kinds are kept, so a second nudge can join without a second file.
 *
 * @param storage - Workspace carrier.
 * @param kind - Which nudge was offered.
 * @param occurrence - What it was offered for, a local `YYYY-MM-DD` or an id.
 */
export const rememberReminderShown = async (
  storage: StoragePort,
  kind: ReminderKind,
  occurrence: string,
): Promise<void> => {
  const asked = await readAsked(storage);
  await storage.writeText(
    REMINDERS_FILE,
    `${JSON.stringify({ version: 1, asked: { ...asked, [kind]: occurrence } }, null, 2)}\n`,
  );
};

/**
 * The raw map, as the file holds it.
 *
 * @param storage - Workspace carrier.
 * @returns What could be read, by kind.
 */
const readAsked = async (storage: StoragePort): Promise<Record<string, string>> => {
  const text = await storage.readText(REMINDERS_FILE).catch(() => null);
  if (text === null) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return {};
  }

  const asked = (parsed as { readonly asked?: unknown }).asked;
  if (typeof asked !== 'object' || asked === null) {
    return {};
  }

  const read: Record<string, string> = {};
  for (const [kind, value] of Object.entries(asked as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim() !== '') {
      read[kind] = value;
    }
  }
  return read;
};
