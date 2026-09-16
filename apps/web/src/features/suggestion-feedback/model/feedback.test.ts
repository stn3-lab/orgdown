import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  parseRejections,
  rejectedKeysOf,
  suggestionKeyText,
  withoutRejected,
  type SuggestionKey,
} from './feedback';
import { FEEDBACK_PATH, readRejections, writeRejections } from './feedback-store';

const rejected = (subject: string, target = 'reading'): SuggestionKey => ({
  surface: 'old-knowledge',
  target,
  subject,
});

describe('what the user has said no to', () => {
  it('keys one suggestion by its surface, its place and its subject', () => {
    // The same document can be noise in one note and the right answer in
    // another, so the place is half of the key.
    expect(suggestionKeyText(rejected('note:old'))).not.toBe(
      suggestionKeyText({ ...rejected('note:old'), target: 'other' }),
    );
    expect(suggestionKeyText(rejected('note:old'))).not.toBe(
      suggestionKeyText({ ...rejected('note:old'), surface: 'revisit' satisfies SuggestionKey['surface'] }),
    );
  });

  it('drops what was rejected, and keeps the rest', () => {
    const candidates = [
      { key: 'note:a', title: 'A' },
      { key: 'note:b', title: 'B' },
    ];
    const keys = rejectedKeysOf([rejected('note:a')]);

    expect(
      withoutRejected(candidates, (candidate) => rejected(candidate.key), keys).map(
        (candidate) => candidate.title,
      ),
    ).toEqual(['B']);
  });

  it('does not carry a rejection into another note', () => {
    const keys = rejectedKeysOf([rejected('note:a', 'reading')]);
    const elsewhere = [{ key: 'note:a' }];

    expect(
      withoutRejected(elsewhere, (candidate) => rejected(candidate.key, 'other'), keys),
    ).toHaveLength(1);
  });

  it('reads what it wrote, and tolerates a file it did not', () => {
    const stored = parseRejections(
      JSON.stringify({
        version: 1,
        rejected: [
          { surface: 'old-knowledge', target: 'reading', subject: 'note:a', day: '2026-09-15' },
          { surface: 'sixth-surface', target: '', subject: 'x', day: '' },
          { surface: 'revisit', target: '', subject: '', day: '' },
          'nonsense',
        ],
      }),
    );

    // A hand-edited file loses the verdicts it cannot explain, not the ones it
    // can — and never the workspace.
    expect(stored).toEqual([
      { surface: 'old-knowledge', target: 'reading', subject: 'note:a', day: '2026-09-15' },
    ]);
    expect(parseRejections(null)).toEqual([]);
    expect(parseRejections('{')).toEqual([]);
    expect(parseRejections('{"rejected":"nope"}')).toEqual([]);
  });
});

describe('the file they live in', () => {
  it('round-trips through the workspace carrier', async () => {
    const storage = createMemoryStorage();
    await writeRejections(storage, [{ ...rejected('note:a'), day: '' }]);

    await expect(readRejections(storage)).resolves.toEqual([
      { surface: 'old-knowledge', target: 'reading', subject: 'note:a', day: '' },
    ]);
    // Beside the workspace, like the transcripts: one directory decides what is
    // content and what is an aid (`ADR-0009`).
    expect(FEEDBACK_PATH).toBe('.orgdown/ai/feedback.json');
  });

  it('reads an absent file as having said nothing', async () => {
    await expect(readRejections(createMemoryStorage())).resolves.toEqual([]);
  });
});
