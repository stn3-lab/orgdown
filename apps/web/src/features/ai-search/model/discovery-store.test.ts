import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  DISCOVERIES_FILE,
  DISCOVERY_MEMORY_DAYS,
  forgetDiscovery,
  readStoredDiscovery,
  rememberDiscovery,
} from './discovery-store';

const now = new Date(2026, 8, 16, 10, 0);
const subject = 'note:间隔重复';

describe('what a note was told about its neighbourhood', () => {
  it('round-trips the answer, with who made it and when', async () => {
    const storage = createMemoryStorage({});

    await rememberDiscovery(
      storage,
      subject,
      {
        at: now.toISOString(),
        agent: 'codex',
        readCount: 4,
        rows: [{ key: 'journal:entry-1', why: '同一件事的另一个说法' }],
      },
      { now },
    );

    await expect(readStoredDiscovery(storage, subject, { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 4,
      rows: [{ key: 'journal:entry-1', why: '同一件事的另一个说法' }],
    });
  });

  it('keeps one note’s answer while remembering another’s', async () => {
    /*
     * Keyed by subject because the question is about one document: two notes
     * asked on the same afternoon are two answers (`ADR-0170`).
     */
    const storage = createMemoryStorage({});

    await rememberDiscovery(
      storage,
      'note:一',
      { at: now.toISOString(), agent: 'codex', readCount: 4, rows: [{ key: 'note:甲', why: '甲' }] },
      { now },
    );
    await rememberDiscovery(
      storage,
      'note:二',
      { at: now.toISOString(), agent: 'codex', readCount: 4, rows: [{ key: 'note:乙', why: '乙' }] },
      { now },
    );

    await expect(readStoredDiscovery(storage, 'note:一', { now })).resolves.toMatchObject({
      rows: [{ key: 'note:甲', why: '甲' }],
    });
    await expect(readStoredDiscovery(storage, 'note:二', { now })).resolves.toMatchObject({
      rows: [{ key: 'note:乙', why: '乙' }],
    });
  });

  it('forgets a subject when the user clears the list', async () => {
    const storage = createMemoryStorage({});
    await rememberDiscovery(
      storage,
      subject,
      { at: now.toISOString(), agent: 'codex', readCount: 4, rows: [{ key: 'note:甲', why: '' }] },
      { now },
    );

    await forgetDiscovery(storage, subject, { now });

    await expect(readStoredDiscovery(storage, subject, { now })).resolves.toBeNull();
  });

  it('does not store an answer that found nothing', async () => {
    // "The agent looked and found nothing" is said on the day it is asked; a
    // stored emptiness would suppress the next question forever.
    const storage = createMemoryStorage({});

    await rememberDiscovery(storage, subject, { at: now.toISOString(), agent: 'codex', readCount: 4, rows: [] }, { now });

    await expect(readStoredDiscovery(storage, subject, { now })).resolves.toBeNull();
    await expect(storage.readText(DISCOVERIES_FILE)).resolves.not.toContain(subject);
  });

  it('forgets an answer older than the window', async () => {
    const long = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DISCOVERY_MEMORY_DAYS - 1);
    const storage = createMemoryStorage({
      [DISCOVERIES_FILE]: `${JSON.stringify({
        version: 1,
        entries: {
          [subject]: { at: long.toISOString(), agent: 'codex', rows: [{ key: 'note:旧', why: '' }] },
        },
      })}\n`,
    });

    await expect(readStoredDiscovery(storage, subject, { now })).resolves.toBeNull();
  });

  it('reads everything it cannot use as nothing remembered', async () => {
    for (const text of [
      '{ not json',
      '[]',
      '{"entries":null}',
      '{"entries":{"note:a":{"at":"not a date","rows":[{"key":"n"}]}}}',
      '{"entries":{"note:a":{"at":"2026-09-16T00:00:00.000Z","rows":[]}}}',
      '{"entries":{"note:a":{"at":"2026-09-16T00:00:00.000Z","rows":[42,{"key":"  "}]}}}',
    ]) {
      const storage = createMemoryStorage({ [DISCOVERIES_FILE]: text });
      await expect(readStoredDiscovery(storage, 'note:a', { now }), text).resolves.toBeNull();
    }
  });
});
