import type { StoragePort } from '@/shared/lib/storage';

/**
 * The judgement the workspace keeps about what to go back to (`F-IA-005` US5,
 * `ADR-0166`).
 *
 * The section's own rules run for free, but the **agent's** answer used to live
 * in a `useState`: leaving the page threw it away, and coming back asked the same
 * question again — the user's tokens spent twice on the same list, and the
 * sentence about *why* something is worth a look gone between one look and the
 * next.
 *
 * Beside the workspace rather than in it, like every file of this kind
 * (`ADR-0158`'s suggestions, `ADR-0165`'s reminders): a judgement about the
 * material is not the material, and deleting this file loses no word the user
 * wrote (`ADR-0002`) — the worst it costs is one more question.
 */
export const REVISITS_FILE = '.orgdown/revisits.json';

/**
 * How long a judgement lasts.
 *
 * The same 30 days as a tag suggestion, for the same reason: the reasons the
 * rules found a document with (unlinked, untagged, unfinished, a month old) are
 * about its own age, and a judgement older than the thing it judged is a
 * sentence about a workspace that has since been written in.
 */
export const REVISIT_MEMORY_DAYS = 30;

/** One document an agent chose, as the file keeps it. */
export interface StoredPick {
  /** Namespaced document key, e.g. `note:间隔重复`; `null` when unreadable. */
  readonly id: string;
  /** The agent's sentence about it. */
  readonly why: string;
}

/** What the agent said, and when. */
export interface StoredRevisits {
  /** When it answered, as an ISO moment — a judgement has a date. */
  readonly at: string;
  /** Which agent answered, for the line that names it. */
  readonly agent: string;
  readonly picks: readonly StoredPick[];
}

/**
 * Reads the last judgement, if there is a usable one.
 *
 * Tolerant, like every derived file here: no file, a broken one, a record with
 * no readable date, or one older than the window all read as "nothing
 * remembered", which costs at most one more question.
 *
 * @param storage - Workspace carrier.
 * @param options - The moment, for the retention rule.
 * @returns The judgement, or `null`.
 */
export const readStoredRevisits = async (
  storage: StoragePort,
  options: { readonly now: Date },
): Promise<StoredRevisits | null> => {
  const text = await storage.readText(REVISITS_FILE).catch(() => null);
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

  const record = parsed as {
    readonly at?: unknown;
    readonly agent?: unknown;
    readonly picks?: unknown;
  };
  const at = typeof record.at === 'string' ? record.at : '';
  const moment = Date.parse(at);
  const cutoff = options.now.getTime() - REVISIT_MEMORY_DAYS * 24 * 60 * 60 * 1000;
  if (Number.isNaN(moment) || moment < cutoff || !Array.isArray(record.picks)) {
    return null;
  }

  const picks: StoredPick[] = [];
  for (const entry of record.picks) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const { id, why } = entry as { readonly id?: unknown; readonly why?: unknown };
    if (typeof id === 'string' && id.trim() !== '') {
      picks.push({ id: id.trim(), why: typeof why === 'string' ? why : '' });
    }
  }
  // A judgement with nothing in it is not worth remembering: it would read as
  // "the agent looked and found nothing", which is said on the day it is made.
  if (picks.length === 0) {
    return null;
  }

  return { at, agent: typeof record.agent === 'string' ? record.agent : '', picks };
};

/**
 * Writes the judgement an agent just made.
 *
 * @param storage - Workspace carrier.
 * @param value - When it answered, which agent, and what it chose.
 */
export const writeStoredRevisits = async (
  storage: StoragePort,
  value: StoredRevisits,
): Promise<void> => {
  await storage.writeText(
    REVISITS_FILE,
    `${JSON.stringify(
      {
        version: 1,
        at: value.at,
        agent: value.agent,
        picks: value.picks.map((pick) => ({ id: pick.id, why: pick.why })),
      },
      null,
      2,
    )}\n`,
  );
};
