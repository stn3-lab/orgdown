/**
 * What a page calls itself, remembered beside the workspace (`F-OE-006` AC3,
 * `ADR-0217`).
 *
 * A card is a title read out of somebody else's page, and this application's
 * rule is that nothing of the sort is written into the note (`ADR-0002`): the
 * author wrote an address, and the address is what stays. The title is kept in
 * `.orgdown/link-cards.json` — the shape the other memories beside the workspace
 * use, tolerant reading and never required — for one reason: without it, opening
 * the same note again would fetch the same page again, and the whole point of
 * the affordance is that the reader decides when that happens.
 *
 * It is deliberately **not** `answer-memory`: nothing was asked about the
 * workspace material, so there is no agent to name and no window to expire
 * against. A card is a fact about a page; deleting the file costs one fetch.
 */

import type { StoragePort } from '@/shared/lib/storage';

/** Where the titles this application read are kept. */
export const LINK_CARDS_FILE = '.orgdown/link-cards.json';

/** One page's title, and when it was read. */
export interface StoredLinkCard {
  /** What the page's `<title>` said. */
  readonly title: string;
  /** When it was read, as an ISO moment; empty when the file did not say. */
  readonly at: string;
}

/**
 * Reads the file's contents.
 *
 * Tolerant, like every other derived file here: no file, a broken one, or a
 * record this version cannot read all mean "not remembered", which costs one
 * fetch and nothing else.
 *
 * @param text - Raw file contents, or `null` when there is none.
 * @returns The titles, by the address as the document wrote it.
 */
export const parseLinkCards = (text: string | null): ReadonlyMap<string, StoredLinkCard> => {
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

  const cards = new Map<string, StoredLinkCard>();
  for (const [url, value] of Object.entries(entries as Record<string, unknown>)) {
    if (url.trim() === '' || typeof value !== 'object' || value === null) {
      continue;
    }
    const record = value as { readonly title?: unknown; readonly at?: unknown };
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    if (title === '') {
      continue;
    }
    cards.set(url, { title, at: typeof record.at === 'string' ? record.at : '' });
  }
  return cards;
};

/**
 * Reads every card, from a carrier that may not have a file at all.
 *
 * @param storage - Workspace carrier.
 * @returns The titles, by address.
 */
const readCards = async (storage: StoragePort): Promise<ReadonlyMap<string, StoredLinkCard>> =>
  parseLinkCards(await storage.readText(LINK_CARDS_FILE).catch(() => null));

/**
 * Reads one address's card.
 *
 * The address is the key **as the document wrote it**: a card is about a link
 * the author typed, so two spellings of the same page are two links (`ADR-0217`).
 *
 * @param storage - Workspace carrier.
 * @param url - The address as the document wrote it.
 * @returns The card, or `null` when this address has not been read yet.
 */
export const readLinkCard = async (
  storage: StoragePort,
  url: string,
): Promise<StoredLinkCard | null> => (await readCards(storage)).get(url) ?? null;

/**
 * Remembers one address's title, and keeps the others.
 *
 * Written as one file rather than one per address, because a card is worth a
 * line and a workspace's links are worth a list; the addresses are sorted so the
 * file reads the same way twice.
 *
 * @param storage - Workspace carrier.
 * @param url - The address as the document wrote it.
 * @param title - What the page said it was called.
 * @param at - When it was read.
 */
export const rememberLinkCard = async (
  storage: StoragePort,
  url: string,
  title: string,
  at: Date,
): Promise<void> => {
  const cards = new Map(await readCards(storage));
  cards.set(url, { title, at: at.toISOString() });
  const entries = Object.fromEntries([...cards.entries()].sort(([left], [right]) => left.localeCompare(right)));
  await storage.writeText(LINK_CARDS_FILE, `${JSON.stringify({ version: 1, entries }, null, 2)}\n`);
};
