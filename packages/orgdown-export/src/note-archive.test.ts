import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { ExportedNote } from './bundle.ts';
import { exportNoteArchive, noteAsHtml, noteAsMarkdown, noteFileNames } from './note-archive.ts';
import { DEFAULT_EXPORT_LAYOUT } from './layout.ts';

/**
 * Reads an archive back with an implementation that has never seen this code
 * (`node:zlib`), the way `zip.test.ts` does: a writer checked against itself
 * would agree with its own mistakes.
 *
 * @param archive - The bytes {@link exportNoteArchive} produced.
 * @returns The files, by path.
 */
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

    files.set(
      name,
      new TextDecoder().decode(
        method === 8 ? new Uint8Array(inflateRawSync(payload)) : Uint8Array.from(payload),
      ),
    );
    at = start + compressed;
  }
  return files;
};

const note = (title: string, body = '正文。'): ExportedNote => ({ title, body });

describe('noteFileNames', () => {
  it('names a file after the note', () => {
    expect(noteFileNames([note('间隔重复'), note('收件箱')], 'md')).toEqual([
      '间隔重复.md',
      '收件箱.md',
    ]);
  });

  it('makes a name every platform can hold', () => {
    // Windows is the strictest of the three, so its set is the rule.
    expect(noteFileNames([note('a/b:c*d?e"f<g>h|i')], 'md')).toEqual(['a-b-c-d-e-f-g-h-i.md']);
    expect(noteFileNames([note('  前后有空格  ')], 'md')).toEqual(['前后有空格.md']);
    expect(noteFileNames([note('.隐藏的')], 'md')).toEqual(['隐藏的.md']);
  });

  it('numbers the second note rather than losing it', () => {
    // One file silently overwriting another loses a note in the act of exporting it.
    expect(noteFileNames([note('周报'), note('周报'), note('周报')], 'md')).toEqual([
      '周报.md',
      '周报 2.md',
      '周报 3.md',
    ]);
  });

  it('folds case when it looks for a collision', () => {
    expect(noteFileNames([note('Notes'), note('notes')], 'md')).toEqual(['Notes.md', 'notes 2.md']);
  });

  it('cuts a title that is a sentence, and keeps the end clean', () => {
    const long = `${'很长的标题'.repeat(30)}。`;
    const [name] = noteFileNames([note(long)], 'md');

    expect(name?.length).toBeLessThanOrEqual('x'.repeat(1).length + 96 + '.md'.length);
    expect(name?.endsWith('.md')).toBe(true);
    expect(name?.includes('。')).toBe(false);
  });

  it('still gives a file to a note with no title at all', () => {
    expect(noteFileNames([note(''), note('   ')], 'md')).toEqual(['note-1.md', 'note-2.md']);
  });

  it('uses the extension it is given', () => {
    expect(noteFileNames([note('甲')], 'html')).toEqual(['甲.html']);
  });
});

describe('exportNoteArchive', () => {
  const bundle = {
    entries: [],
    notes: [note('第一篇', '甲。'), note('第二篇', '乙。')],
  };

  it('writes one file per note, in the order the notes are in', async () => {
    const files = unzip(await exportNoteArchive(bundle, { format: 'markdown' }));

    expect([...files.keys()]).toEqual(['第一篇.md', '第二篇.md']);
    expect(files.get('第一篇.md')).toBe('# 第一篇\n\n甲。\n');
    expect(files.get('第二篇.md')).toBe('# 第二篇\n\n乙。\n');
  });

  it('puts the files in a folder when one is named', async () => {
    const files = unzip(await exportNoteArchive(bundle, { format: 'markdown', folder: '笔记' }));

    expect([...files.keys()]).toEqual(['笔记/第一篇.md', '笔记/第二篇.md']);
  });

  it('writes HTML when the caller asks for it', async () => {
    const files = unzip(await exportNoteArchive(bundle, { format: 'html' }));

    expect([...files.keys()]).toEqual(['第一篇.html', '第二篇.html']);
    expect(files.get('第一篇.html')).toContain('<h1>第一篇</h1>');
    // A standalone document, not a fragment: a reader can just open it.
    expect(files.get('第一篇.html')).toContain('<!doctype html>');
  });

  it('is the same bytes for the same notes, so two exports of one vault can be diffed', async () => {
    const options = { format: 'markdown' as const };
    const first = await exportNoteArchive(bundle, options);
    const second = await exportNoteArchive(bundle, options);

    expect([...first]).toEqual([...second]);
  });

  it('writes an archive with nothing in it when there is nothing to export', async () => {
    const files = unzip(await exportNoteArchive({ notes: [] }, { format: 'markdown' }));

    expect(files.size).toBe(0);
  });
});

describe('one note as its own document', () => {
  const note: ExportedNote = { title: '间隔重复', body: '* 为什么有效\n  忘记不是失败。' };

  it('says the title once, and starts the note one level in', () => {
    // In the bundle export the same note is a section under somebody else's
    // document; here it *is* the document.
    expect(noteAsMarkdown(note)).toBe(
      ['# 间隔重复', '', '## 为什么有效', '  忘记不是失败。', ''].join('\n'),
    );
  });

  it('writes a note with no body as just its title', () => {
    expect(noteAsMarkdown({ title: '空的', body: '' })).toBe('# 空的\n');
  });

  it('writes HTML that a browser can open as it is', () => {
    const html = noteAsHtml(note, DEFAULT_EXPORT_LAYOUT);

    expect(html).toContain('<title>间隔重复</title>');
    expect(html).toContain('<h1>间隔重复</h1>');
    expect(html).toContain('为什么有效');
    // The title is not written twice, once as the document and once as a section.
    expect(html.match(/<h1>/gu)).toHaveLength(1);
  });
});
