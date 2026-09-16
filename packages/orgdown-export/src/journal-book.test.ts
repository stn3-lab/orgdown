import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { exportJournalToEpub, journalBookChapters, journalBookTitle } from './journal-book.ts';
import type { ExportBundle } from './bundle.ts';

/** Reads an archive the way a reader would: local headers, in order. */
const unzip = (archive: Uint8Array): Map<string, string> => {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const files = new Map<string, string>();
  let at = 0;

  while (at < archive.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const compressed = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(archive.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extraLength;
    const payload = archive.subarray(start, start + compressed);

    files.set(name, new TextDecoder().decode(method === 8 ? inflateRawSync(payload) : payload));
    at = start + compressed;
  }
  return files;
};

/** The bundle a timeline export hands over: entries newest first, then notes. */
const bundle = (overrides: Partial<ExportBundle> = {}): ExportBundle => ({
  entries: [
    { day: '2026-09-16', content: '下午又想到一句。' },
    { day: '2026-09-14', content: '这周把它写进了模板。\n- [X] 三件事' },
    { day: '2026-09-16', content: '早上写下第一句。' },
  ],
  notes: [],
  ...overrides,
});

describe('journalBookChapters', () => {
  it('puts a day in one chapter, read from the beginning', () => {
    /*
     * `ADR-0154`: the waterfall is newest first because it is what just
     * happened, and a book is read forward. The entries inside a day keep the
     * order they were written in.
     */
    const chapters = journalBookChapters(bundle());

    expect(chapters.map((chapter) => chapter.title)).toEqual([
      '2026年9月14日 周一',
      '2026年9月16日 周三',
    ]);
    expect(chapters[1]?.body).toBe('下午又想到一句。\n\n早上写下第一句。');
    expect(chapters[0]?.body).toBe('这周把它写进了模板。\n- [X] 三件事');
  });

  it('keeps the notes a search matched as chapters of their own', () => {
    // The same scope as every other export in that menu (`F-OI-001`): a book
    // that dropped half of what was on screen would be about something else.
    const chapters = journalBookChapters(
      bundle({ notes: [{ title: '技术调研报告', body: '* 结论\n\n一句话。' }] }),
    );

    expect(chapters.map((chapter) => chapter.title)).toEqual([
      '2026年9月14日 周一',
      '2026年9月16日 周三',
      '技术调研报告',
    ]);
  });

  it('answers with nothing for a bundle that holds nothing', () => {
    expect(journalBookChapters(bundle({ entries: [], notes: [] }))).toEqual([]);
  });
});

describe('journalBookTitle', () => {
  it('says which stretch of the journal the book covers', () => {
    expect(journalBookTitle(bundle())).toBe('日记 · 2026年9月14日 – 2026年9月16日');
  });

  it('names one day for a book of one day', () => {
    expect(
      journalBookTitle(bundle({ entries: [{ day: '2026-09-16', content: '一句。' }] })),
    ).toBe('日记 · 2026年9月16日');
  });

  it('falls back to the plain name for a bundle with no entries', () => {
    expect(journalBookTitle(bundle({ entries: [], notes: [] }))).toBe('日记');
  });
});

describe('exportJournalToEpub', () => {
  it('writes a book whose chapters are the days, oldest first', async () => {
    const files = unzip(await exportJournalToEpub(bundle()));
    const nav = files.get('OEBPS/nav.xhtml') ?? '';
    const first = files.get('OEBPS/chapter-1.xhtml') ?? '';
    const second = files.get('OEBPS/chapter-2.xhtml') ?? '';

    // The book's own name and its range, on the title page and in the metadata.
    expect(files.get('OEBPS/content.opf')).toContain('日记 · 2026年9月14日 – 2026年9月16日');
    expect(nav).toContain('2026年9月14日 周一');
    expect(nav).toContain('2026年9月16日 周三');
    // Chapter one is the older day, and its entries are the text that was there.
    expect(first).toContain('这周把它写进了模板。');
    expect(first).toContain('三件事');
    expect(second).toContain('下午又想到一句。');
    expect(second).toContain('早上写下第一句。');
  });

  it('is the same bytes for the same text', async () => {
    // Nothing here reads a clock, so an export can be compared (`ADR-0085`).
    const once = await exportJournalToEpub(bundle());
    const twice = await exportJournalToEpub(bundle());

    expect(Array.from(once)).toEqual(Array.from(twice));
  });
});
