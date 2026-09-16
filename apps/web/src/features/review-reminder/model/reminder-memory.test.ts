import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  readReminderMemory,
  rememberReminderShown,
  REMINDERS_FILE,
} from './reminder-memory';

describe('what the workspace remembers about reminders', () => {
  it('remembers nothing until something is said', async () => {
    await expect(readReminderMemory(createMemoryStorage({}))).resolves.toEqual({});
  });

  it('round-trips the occurrence it was told about', async () => {
    const storage = createMemoryStorage({});

    await rememberReminderShown(storage, 'review', '2026-09-18');

    await expect(storage.readText(REMINDERS_FILE)).resolves.toContain('2026-09-18');
    await expect(readReminderMemory(storage)).resolves.toEqual({ review: '2026-09-18' });
  });

  it('keeps the other kinds when one is written', async () => {
    /*
     * One file, keyed by kind, so a second nudge can join without a second file
     * and without one writer dropping another's answer (`ADR-0165`).
     */
    const storage = createMemoryStorage({
      [REMINDERS_FILE]: `${JSON.stringify({
        version: 1,
        asked: { review: '2026-09-11', somethingElse: 'kept' },
      })}\n`,
    });

    await rememberReminderShown(storage, 'review', '2026-09-18');

    const written = JSON.parse((await storage.readText(REMINDERS_FILE)) ?? '{}') as {
      readonly asked?: Record<string, string>;
    };
    expect(written.asked).toEqual({ review: '2026-09-18', somethingElse: 'kept' });
  });

  it('reads everything it cannot understand as "nothing said"', async () => {
    /*
     * The worst a broken file can cost is one repeated nudge, which is the same
     * file-deleted case: this is a memory, not knowledge (`ADR-0002`).
     */
    for (const text of [
      '{ not json',
      '[]',
      '"2026-09-18"',
      '{"asked":null}',
      '{"asked":{"review":42}}',
      '{"asked":{"review":"   "}}',
      '{"version":1}',
    ]) {
      const storage = createMemoryStorage({ [REMINDERS_FILE]: text });
      await expect(readReminderMemory(storage), text).resolves.toEqual({});
    }
  });
});
