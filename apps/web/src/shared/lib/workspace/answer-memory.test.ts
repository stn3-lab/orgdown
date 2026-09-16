import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  forgetAnswer,
  readAnswer,
  rememberAnswer,
  type AnswerMemory,
} from './answer-memory';

/** A row shape of this test's own: the envelope must not know about features. */
interface ToyRow {
  readonly id: string;
  readonly why: string;
}

const TOYS: AnswerMemory<ToyRow> = {
  file: '.orgdown/toys.json',
  days: 30,
  readRow: (value) => {
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const { id, why } = value as { readonly id?: unknown; readonly why?: unknown };
    return typeof id === 'string' && id.trim() !== ''
      ? { id: id.trim(), why: typeof why === 'string' ? why : '' }
      : null;
  },
};

const now = new Date(2026, 8, 16, 10, 0);

describe('a judgement that outlives the page', () => {
  it('round-trips one subject, with who said it and when', async () => {
    const storage = createMemoryStorage({});

    await rememberAnswer(
      storage,
      'note:一',
      { at: now.toISOString(), agent: 'codex', readCount: 4, rows: [{ id: 'note:二', why: '同一件事' }] },
      TOYS,
      { now },
    );

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 4,
      rows: [{ id: 'note:二', why: '同一件事' }],
    });
  });

  it('keeps one subject while remembering another', async () => {
    /*
     * A file holds every subject's answer because a feature can ask about more
     * than one thing — one note, then another — and paying for the second must
     * not throw away the first.
     */
    const storage = createMemoryStorage({});
    const answer = (id: string) => ({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 2,
      rows: [{ id, why: 'r' }],
    });

    await rememberAnswer(storage, 'note:一', answer('note:x'), TOYS, { now });
    await rememberAnswer(storage, 'note:二', answer('note:y'), TOYS, { now });

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toMatchObject({
      rows: [{ id: 'note:x', why: 'r' }],
    });
    await expect(readAnswer(storage, 'note:二', TOYS, { now })).resolves.toMatchObject({
      rows: [{ id: 'note:y', why: 'r' }],
    });
  });

  it('forgets an answer that kept nothing, rather than storing an emptiness', async () => {
    /*
     * "It looked and found nothing" is said on the day it is asked. A stored
     * emptiness would suppress the next question forever, which is the opposite
     * of what an empty answer means.
     */
    const storage = createMemoryStorage({});
    await rememberAnswer(
      storage,
      'note:一',
      { at: now.toISOString(), agent: 'codex', readCount: 2, rows: [{ id: 'x', why: '' }] },
      TOYS,
      { now },
    );
    await rememberAnswer(
      storage,
      'note:一',
      { at: now.toISOString(), agent: 'codex', readCount: 2, rows: [] },
      TOYS,
      { now },
    );

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toBeNull();
    await expect(storage.readText('.orgdown/toys.json')).resolves.not.toContain('note:一');
  });

  it('reads an answer older than the window as nothing remembered', async () => {
    const storage = createMemoryStorage({
      '.orgdown/toys.json': `${JSON.stringify({
        version: 1,
        entries: {
          'note:一': {
            at: new Date(2026, 6, 1).toISOString(),
            agent: 'codex',
            readCount: 1,
            rows: [{ id: 'x', why: 'r' }],
          },
        },
      })}\n`,
    });

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toBeNull();
  });

  it('drops a row the feature cannot use, and an answer left with none', async () => {
    /*
     * The row is the feature's business: this module only knows that a reader
     * refused something. An answer whose rows are all refused is the same as no
     * answer — which costs at most one more question.
     */
    const storage = createMemoryStorage({
      '.orgdown/toys.json': `${JSON.stringify({
        version: 1,
        entries: {
          'note:一': { at: now.toISOString(), agent: 'codex', readCount: 3, rows: [{ id: '  ' }] },
          'note:二': {
            at: now.toISOString(),
            agent: 'codex',
            rows: [{ id: 'x', why: 'r' }, 42, { id: '  ' }],
          },
        },
      })}\n`,
    });

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toBeNull();
    // No `readCount` in the file: the number of rows is the honest fallback.
    await expect(readAnswer(storage, 'note:二', TOYS, { now })).resolves.toEqual({
      at: now.toISOString(),
      agent: 'codex',
      readCount: 1,
      rows: [{ id: 'x', why: 'r' }],
    });
  });

  it('reads a file it cannot use as nothing remembered', async () => {
    for (const text of ['{ not json', '[]', '{"entries":null}', '']) {
      const storage = createMemoryStorage({ '.orgdown/toys.json': text });
      await expect(readAnswer(storage, 'note:一', TOYS, { now }), text).resolves.toBeNull();
    }
  });

  it('forgets one subject and leaves the others alone', async () => {
    const storage = createMemoryStorage({});
    const answer = {
      at: now.toISOString(),
      agent: 'codex',
      readCount: 1,
      rows: [{ id: 'x', why: 'r' }],
    };
    await rememberAnswer(storage, 'note:一', answer, TOYS, { now });
    await rememberAnswer(storage, 'note:二', answer, TOYS, { now });

    await forgetAnswer(storage, 'note:一', TOYS, { now });

    await expect(readAnswer(storage, 'note:一', TOYS, { now })).resolves.toBeNull();
    await expect(readAnswer(storage, 'note:二', TOYS, { now })).resolves.not.toBeNull();
  });
});
