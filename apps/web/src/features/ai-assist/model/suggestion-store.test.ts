import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  SUGGESTIONS_FILE,
  readStoredSuggestions,
  writeStoredSuggestions,
} from './suggestion-store';

const NOW = new Date(2026, 8, 16, 10, 0);

describe('the suggestion store', () => {
  it('remembers what was proposed, and when', async () => {
    const storage = createMemoryStorage();

    await writeStoredSuggestions(
      storage,
      new Map([['entry-1', { tags: ['会议', '待跟进'], at: NOW.toISOString() }]]),
      { now: NOW },
    );
    const read = await readStoredSuggestions(storage, { now: NOW });

    expect(read.get('entry-1')).toEqual({ tags: ['会议', '待跟进'], at: NOW.toISOString() });
    // Beside the workspace, not in it: `notes/` and `journal/` are the user's.
    await expect(storage.readText(SUGGESTIONS_FILE)).resolves.toContain('"version": 1');
  });

  it('forgets a record from outside the window', async () => {
    /*
     * The record is what stops the quiet pass asking forever, and expiring it is
     * what lets material be considered again later (`ADR-0158`).
     */
    const storage = createMemoryStorage({
      [SUGGESTIONS_FILE]: JSON.stringify({
        version: 1,
        entries: {
          old: { tags: ['甲'], at: new Date(2026, 0, 1).toISOString() },
          fresh: { tags: ['乙'], at: NOW.toISOString() },
        },
      }),
    });

    const read = await readStoredSuggestions(storage, { now: NOW });

    expect([...read.keys()]).toEqual(['fresh']);
  });

  it('reads a missing, broken or hand-edited file as "nothing was asked"', async () => {
    // The worst a broken file can cost is one more question.
    await expect(readStoredSuggestions(createMemoryStorage(), { now: NOW })).resolves.toEqual(
      new Map(),
    );
    await expect(
      readStoredSuggestions(
        createMemoryStorage({ [SUGGESTIONS_FILE]: '{ not json' }),
        { now: NOW },
      ),
    ).resolves.toEqual(new Map());
    await expect(
      readStoredSuggestions(
        createMemoryStorage({
          [SUGGESTIONS_FILE]: JSON.stringify({
            entries: { a: { tags: ['甲', 7, ''], at: NOW.toISOString() }, b: 'nonsense', c: {} },
          }),
        }),
        { now: NOW },
      ),
    ).resolves.toEqual(new Map([['a', { tags: ['甲'], at: NOW.toISOString() }]]));
  });

  it('keeps a record whose answer was nothing', async () => {
    // "Asked, and there was nothing" is an answer: without it the pass would ask
    // about the same entry on every tick.
    const storage = createMemoryStorage();

    await writeStoredSuggestions(storage, new Map([['entry-1', { tags: [], at: NOW.toISOString() }]]), {
      now: NOW,
    });
    const read = await readStoredSuggestions(storage, { now: NOW });

    expect(read.has('entry-1')).toBe(true);
    expect(read.get('entry-1')?.tags).toEqual([]);
  });
});
