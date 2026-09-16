import type { StoragePort } from '@/shared/lib/storage';

/**
 * Where the suggestions the workspace keeps live (`F-IA-002`, `ADR-0158`).
 *
 * Beside the workspace rather than in it, for the reason every file of this kind
 * has (`ADR-0009`'s conversations, `ADR-0135`'s plugin state, `ADR-0152`'s
 * activity record): a proposal is not something the user wrote, and deleting this
 * file loses no word of theirs (`ADR-0002`). What it is *not* is rebuildable — it
 * is the one thing here that somebody's agent said — and that is exactly why it
 * is written down: a suggestion that vanished with the page was intelligence the
 * application forgot between one look and the next.
 */
export const SUGGESTIONS_FILE = '.orgdown/suggestions.json';

/**
 * How long a record of "this was looked at" lasts.
 *
 * The record is what keeps the quiet pass from asking about the same entry
 * forever, and expiring it is what lets material be considered again later —
 * a plant that has been watered once is not watered forever.
 */
export const SUGGESTION_MEMORY_DAYS = 30;

/** What is remembered about one entry. */
export interface StoredSuggestion {
  /** The tags proposed and not yet accepted or dropped. */
  readonly tags: readonly string[];
  /** When the agent was asked about it. */
  readonly at: string;
}

/**
 * Reads what the workspace remembers.
 *
 * Tolerant, like every derived file: a missing file means nothing has been
 * asked, and a broken one is read as the same thing — the worst it can cost is
 * one more question.
 *
 * @param storage - Workspace carrier.
 * @param options - The moment, for the retention rule.
 * @returns The records, by entry id.
 */
export const readStoredSuggestions = async (
  storage: StoragePort,
  options: { readonly now: Date },
): Promise<ReadonlyMap<string, StoredSuggestion>> => {
  const text = await storage.readText(SUGGESTIONS_FILE).catch(() => null);
  if (text === null) {
    return new Map();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new Map();
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return new Map();
  }

  const entries = (parsed as { readonly entries?: unknown }).entries;
  if (typeof entries !== 'object' || entries === null) {
    return new Map();
  }

  const cutoff = options.now.getTime() - SUGGESTION_MEMORY_DAYS * 24 * 60 * 60 * 1000;
  const records = new Map<string, StoredSuggestion>();
  for (const [id, value] of Object.entries(entries as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) {
      continue;
    }
    const record = value as { readonly tags?: unknown; readonly at?: unknown };
    const at = typeof record.at === 'string' ? record.at : '';
    const moment = Date.parse(at);
    // A record with no readable time, or an old one, is not remembered: the
    // entry becomes fair to ask about again.
    if (Number.isNaN(moment) || moment < cutoff) {
      continue;
    }
    const tags = Array.isArray(record.tags)
      ? record.tags.filter((tag): tag is string => typeof tag === 'string' && tag !== '')
      : [];
    records.set(id, { tags, at });
  }
  return records;
};

/**
 * Writes what the workspace remembers.
 *
 * The whole file is rewritten, because the record is small and its state is a
 * map: a partial write would leave a suggestion the user already accepted, which
 * is worse than a file that is briefly behind.
 *
 * @param storage - Workspace carrier.
 * @param records - The records, by entry id.
 * @param options - The moment, written as the file's own stamp.
 */
export const writeStoredSuggestions = async (
  storage: StoragePort,
  records: ReadonlyMap<string, StoredSuggestion>,
  options: { readonly now: Date },
): Promise<void> => {
  const entries: Record<string, { readonly tags: readonly string[]; readonly at: string }> = {};
  for (const [id, record] of records) {
    entries[id] = { tags: record.tags, at: record.at };
  }
  await storage.writeText(
    SUGGESTIONS_FILE,
    `${JSON.stringify({ version: 1, updatedAt: options.now.toISOString(), entries }, null, 2)}\n`,
  );
};
