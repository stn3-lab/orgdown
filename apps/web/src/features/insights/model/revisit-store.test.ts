import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  readStoredRevisits,
  REVISIT_MEMORY_DAYS,
  REVISITS_FILE,
  writeStoredRevisits,
} from './revisit-store';

const now = new Date(2026, 8, 16, 10, 0);

describe('the judgement the workspace keeps', () => {
  it('round-trips what the agent said, and when', async () => {
    const storage = createMemoryStorage({});

    await writeStoredRevisits(storage, {
      at: now.toISOString(),
      agent: 'codex',
      picks: [{ id: 'note:间隔重复', why: '还用得上' }],
    });

    await expect(readStoredRevisits(storage, { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      picks: [{ id: 'note:间隔重复', why: '还用得上' }],
    });
  });

  it('reads nothing when there is nothing to read', async () => {
    await expect(readStoredRevisits(createMemoryStorage({}), { now })).resolves.toBeNull();
  });

  it('forgets a judgement older than the window', async () => {
    /*
     * The reasons the rules find a document with are about its own age, so a
     * judgement older than the thing it judged is a sentence about a workspace
     * that has since been written in (`ADR-0166`).
     */
    const long = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - REVISIT_MEMORY_DAYS - 1,
    );
    const storage = createMemoryStorage({
      [REVISITS_FILE]: `${JSON.stringify({
        version: 1,
        at: long.toISOString(),
        agent: 'codex',
        picks: [{ id: 'note:旧', why: '很久以前说的' }],
      })}\n`,
    });

    await expect(readStoredRevisits(storage, { now })).resolves.toBeNull();
  });

  it('drops what it cannot use rather than guessing', async () => {
    for (const text of [
      '{ not json',
      '[]',
      '{"at":"not a date","picks":[{"id":"a","why":""}]}',
      `${JSON.stringify({ version: 1, at: now.toISOString() })}`,
      `${JSON.stringify({ version: 1, at: now.toISOString(), picks: 'a' })}`,
      // A judgement with nothing in it is not a judgement: "the agent looked and
      // found nothing" is said on the day it is made, not remembered.
      `${JSON.stringify({ version: 1, at: now.toISOString(), picks: [] })}`,
    ]) {
      const storage = createMemoryStorage({ [REVISITS_FILE]: text });
      await expect(readStoredRevisits(storage, { now }), text).resolves.toBeNull();
    }

    // One pick that cannot be read costs that pick, not the whole judgement.
    const storage = createMemoryStorage({
      [REVISITS_FILE]: `${JSON.stringify({
        version: 1,
        at: now.toISOString(),
        agent: 'codex',
        picks: [42, { id: '  ', why: 'x' }, { id: 'note:好', why: '留下的' }],
      })}\n`,
    });
    await expect(readStoredRevisits(storage, { now })).resolves.toMatchObject({
      picks: [{ id: 'note:好', why: '留下的' }],
    });
  });
});
