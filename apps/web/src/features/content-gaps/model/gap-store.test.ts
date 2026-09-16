import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import { GAPS_FILE, gapSubject, readStoredGaps, rememberGaps } from './gap-store';

const now = new Date(2026, 8, 16, 10, 0);

describe('what a note has been told it is missing', () => {
  it('round-trips a judgement, keyed by the note', async () => {
    const storage = createMemoryStorage({});

    await rememberGaps(
      storage,
      'reading',
      {
        at: now.toISOString(),
        agent: 'codex',
        readCount: 1,
        rows: [{ id: '检查清单', topic: '每一步的验收方式', why: '你别的两篇都先写清楚谁来验收' }],
      },
      { now },
    );

    await expect(readStoredGaps(storage, 'reading', { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 1,
      rows: [{ id: '检查清单', topic: '每一步的验收方式', why: '你别的两篇都先写清楚谁来验收' }],
    });
    // The subject is the file's own spelling of "this note".
    await expect(storage.readText(GAPS_FILE)).resolves.toContain(gapSubject('reading'));
    await expect(readStoredGaps(storage, 'another-note', { now })).resolves.toBeNull();
  });

  it('drops a row with nothing to write', async () => {
    /*
     * The topic is what the row's buttons put into the note, so a row without
     * one is not a suggestion — and an answer whose rows are all dropped reads
     * as nothing remembered.
     */
    const storage = createMemoryStorage({
      [GAPS_FILE]: `${JSON.stringify({
        version: 1,
        entries: {
          'note:reading': {
            at: now.toISOString(),
            agent: 'codex',
            readCount: 1,
            rows: [{ id: '检查清单', topic: '', why: '说了原因但不知道写什么' }],
          },
        },
      })}\n`,
    });

    await expect(readStoredGaps(storage, 'reading', { now })).resolves.toBeNull();
  });
});
