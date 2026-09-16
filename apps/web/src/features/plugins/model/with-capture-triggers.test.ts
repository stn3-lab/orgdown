import { describe, expect, it } from 'vitest';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { createJournalRepository } from '@/entities/journal-entry/api/journal-repository';
import type { PluginCaptureEvent } from '@/shared/api/plugin-bridge';
import { withCaptureTriggers } from './with-capture-triggers';

/** A repository over an empty workspace, with the reports it made. */
const repositoryWith = (): {
  readonly repository: ReturnType<typeof createJournalRepository>;
  readonly reported: PluginCaptureEvent[];
  readonly storage: ReturnType<typeof createMemoryStorage>;
} => {
  const reported: PluginCaptureEvent[] = [];
  const storage = createMemoryStorage();
  const repository = createJournalRepository(storage, 'weekly');
  return {
    repository: withCaptureTriggers(repository, (capture) => reported.push(capture)),
    reported,
    storage,
  };
};

describe('withCaptureTriggers', () => {
  it('reports every entry written through it, with the day it belongs to', async () => {
    /*
     * The seam is the repository because every surface that writes an entry goes
     * through it (`ADR-0134`) — so the composer, the capture window, a promotion
     * and an appointment are all one thing here.
     */
    const { repository, reported } = repositoryWith();

    const written = await repository.capture('买牛奶', {}, { at: '2026-09-07T01:15:00.000Z' });

    expect(written).not.toBeNull();
    expect(reported).toEqual([
      { id: written?.id ?? '', day: written?.day ?? '', content: '买牛奶' },
    ]);
    /*
     * The day is the entry's own, not "today": the calendar writes an
     * appointment into the day it is *about* (`ADR-0028`), and a plugin told the
     * wrong day would be told something the file does not say.
     */
    expect(reported[0]?.day).toBe(written?.day);
  });

  it('reports an entry written into the day it is about, not into today', async () => {
    const { repository, reported, storage } = repositoryWith();

    await repository.capture('22 号开会', {}, { day: '2026-09-22', at: '2026-09-22T02:00:00.000Z' });

    expect(reported[0]?.day).toBe('2026-09-22');
    // …and that is the entry the repository actually wrote, into the bucket the
    // same date resolves to.
    await expect(repository.documentById('journal', reported[0]?.id ?? '')).resolves.not.toBeNull();
    await expect(
      storage.readText(resolveJournalBucket(new Date(2026, 8, 22, 2), 'weekly').path),
    ).resolves.toContain('22 号开会');
  });

  it('says nothing about a capture that stored nothing', async () => {
    // An empty entry is not an entry: nothing landed, so nothing is reported.
    const { repository, reported } = repositoryWith();

    await expect(repository.capture('   ')).resolves.toBeNull();

    expect(reported).toEqual([]);
  });
});
