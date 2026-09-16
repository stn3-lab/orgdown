import { describe, expect, it } from 'vitest';
import { isStoredText, textOfStored, updatedAtOfStored } from './indexeddb-storage';

/*
 * jsdom has no IndexedDB, so these are the parts of the browser carrier that can
 * be checked here — and they are the parts that decide whether somebody's
 * existing workspace still opens (`ADR-0020`).
 */
describe('what the browser carrier reads back', () => {
  it('reads the text of a record written with a time', () => {
    const record = { text: '正文', updatedAt: 1_700_000_000_000 };

    expect(textOfStored(record)).toBe('正文');
    expect(updatedAtOfStored(record)).toBe(1_700_000_000_000);
  });

  it('reads a record an older version wrote, as text with no time', () => {
    // Records used to be the string itself; they are read rather than migrated,
    // because a guessed time is worse than an absent one.
    expect(textOfStored('旧格式')).toBe('旧格式');
    expect(updatedAtOfStored('旧格式')).toBeNull();
  });

  it('reports no time for a record that never carried one', () => {
    expect(updatedAtOfStored({ text: '正文' })).toBeNull();
    expect(updatedAtOfStored({ text: '正文', updatedAt: 'yesterday' })).toBeNull();
  });

  it('is not a text record when it is bytes or nothing', () => {
    expect(textOfStored(new Blob(['x']))).toBeNull();
    expect(textOfStored(undefined)).toBeNull();
    expect(textOfStored(null)).toBeNull();
    expect(isStoredText({ text: 7 })).toBe(false);
  });
});
