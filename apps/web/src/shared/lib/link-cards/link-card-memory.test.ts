import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  LINK_CARDS_FILE,
  parseLinkCards,
  readLinkCard,
  rememberLinkCard,
} from './link-card-memory';

/** A file as an earlier version, or a person, might have left it. */
const fileOf = (entries: unknown): string => JSON.stringify({ version: 1, entries });

describe('parseLinkCards', () => {
  it('reads nothing out of a file that is not there', () => {
    expect(parseLinkCards(null).size).toBe(0);
  });

  it('reads nothing out of a file it cannot make sense of', () => {
    // Half-written JSON, a JSON array, and entries that are not objects: all of
    // them cost one fetch, and none of them is worth reporting to anybody.
    for (const text of ['{', '[]', '{"entries": 7}', '{"entries": {"https://a": 3}}']) {
      expect(parseLinkCards(text).size).toBe(0);
    }
  });

  it('drops a record with no title and keeps the rest', () => {
    const cards = parseLinkCards(
      fileOf({
        'https://example.com/a': { title: '  一篇报道  ', at: '2026-09-17T00:00:00.000Z' },
        'https://example.com/b': { title: '   ', at: '2026-09-17T00:00:00.000Z' },
        'https://example.com/c': {},
      }),
    );

    expect([...cards.keys()]).toEqual(['https://example.com/a']);
    expect(cards.get('https://example.com/a')).toEqual({
      title: '一篇报道',
      at: '2026-09-17T00:00:00.000Z',
    });
  });
});

describe('link card memory', () => {
  it('remembers one address beside the workspace, and gives it back', async () => {
    const storage = createMemoryStorage();

    await expect(readLinkCard(storage, 'https://example.com/a')).resolves.toBeNull();
    await rememberLinkCard(storage, 'https://example.com/a', '一篇报道', new Date('2026-09-17T08:00:00Z'));

    await expect(readLinkCard(storage, 'https://example.com/a')).resolves.toEqual({
      title: '一篇报道',
      at: '2026-09-17T08:00:00.000Z',
    });
    // One file beside the workspace, and nothing else: a card is not knowledge,
    // so it is not a document (`ADR-0002`).
    await expect(storage.list()).resolves.toEqual([LINK_CARDS_FILE]);
    await expect(storage.readText(LINK_CARDS_FILE)).resolves.toContain('一篇报道');
  });

  it('keeps the cards it already had', async () => {
    const storage = createMemoryStorage({
      [LINK_CARDS_FILE]: fileOf({
        'https://example.com/a': { title: '甲', at: '2026-09-01T00:00:00.000Z' },
      }),
    });

    await rememberLinkCard(storage, 'https://example.com/b', '乙', new Date('2026-09-17T08:00:00Z'));

    await expect(readLinkCard(storage, 'https://example.com/a')).resolves.toEqual({
      title: '甲',
      at: '2026-09-01T00:00:00.000Z',
    });
    await expect(readLinkCard(storage, 'https://example.com/b')).resolves.toEqual({
      title: '乙',
      at: '2026-09-17T08:00:00.000Z',
    });
  });

  it('keeps two spellings of the same page apart', async () => {
    // The key is the address **as the document wrote it** (`ADR-0217` §4): a
    // card is about a link the author typed, so a trailing slash is a different
    // link, and neither one is the other's answer.
    const storage = createMemoryStorage();
    await rememberLinkCard(storage, 'https://example.com/a', '甲', new Date('2026-09-17T08:00:00Z'));

    await expect(readLinkCard(storage, 'https://example.com/a/')).resolves.toBeNull();
  });
});
