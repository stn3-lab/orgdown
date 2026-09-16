import { describe, expect, it } from 'vitest';
import { notionTitle, notionZipToNotes } from './notion.ts';
import { archiveOf } from './zip-fixture.ts';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

/** One page with a picture beside it, and a database, as Notion exports them. */
const EXPORT = [
  {
    path: '间隔重复 1f2e3d4c5b6a79887766554433221100.md',
    bytes: text('# 为什么有效\n\n忘记不是失败，是安排才是难点。\n\n![白板](间隔重复%201f2e3d4c5b6a79887766554433221100/白板.png)\n'),
  },
  {
    path: '间隔重复 1f2e3d4c5b6a79887766554433221100/白板.png',
    bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47]),
  },
  { path: '任务库 00112233445566778899aabbccddeeff.csv', bytes: text('名字,状态\n甲,待办\n') },
];

describe('notionTitle', () => {
  it('takes Notion id off the name a person wrote', () => {
    expect(notionTitle('间隔重复 1f2e3d4c5b6a79887766554433221100.md')).toBe('间隔重复');
    expect(notionTitle('子页面/读书 1f2e3d4c5b6a79887766554433221100.md')).toBe('读书');
  });

  it('leaves a name alone when it carries no id', () => {
    expect(notionTitle('随手记.md')).toBe('随手记');
  });
});

describe('notionZipToNotes', () => {
  it('reads one note per page, named without the id', async () => {
    const notes = await notionZipToNotes(archiveOf(EXPORT));

    expect(notes.map((note) => note.title)).toEqual(['为什么有效']);
  });

  it('converts the page with the Markdown reader', async () => {
    const [note] = await notionZipToNotes(archiveOf(EXPORT));

    // The page titled itself with a heading, so the front matter rule of the
    // Markdown reader applies (`ADR-0075`) and the body starts below it.
    expect(note?.body).toContain('忘记不是失败，是安排才是难点。');
    expect(note?.body).toContain('[[间隔重复%201f2e3d4c5b6a79887766554433221100/白板.png][白板]]');
  });

  it('carries the page files out of the archive', async () => {
    const [note] = await notionZipToNotes(archiveOf(EXPORT));

    expect(note?.assets?.map((asset) => asset.path)).toEqual([
      '间隔重复 1f2e3d4c5b6a79887766554433221100/白板.png',
    ]);
    expect(note?.assets?.[0]?.bytes.slice(0, 4)).toEqual(
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47]),
    );
  });

  it('reports a database instead of guessing at its columns', async () => {
    const [note] = await notionZipToNotes(archiveOf(EXPORT));

    expect(note?.kept).toContainEqual({ line: 0, reason: 'database', text: '任务库' });
  });

  it('has nothing to say about a zip that holds no pages', async () => {
    const notes = await notionZipToNotes(archiveOf([{ path: '照片.png', bytes: text('x') }]));

    expect(notes).toEqual([]);
  });
});
