import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { exportBookToEpub, exportToEpub, referencedImages } from './epub';

/** One entry of an archive, as a reader sees it. */
interface ReadEntry {
  readonly method: number;
  readonly text: string;
}

/** Reads an archive, the way a reader would: local headers, in order. */
const unzip = (archive: Uint8Array): Map<string, ReadEntry> => {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const files = new Map<string, ReadEntry>();
  let at = 0;

  while (at < archive.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const compressed = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(archive.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extraLength;
    const payload = archive.subarray(start, start + compressed);

    files.set(name, {
      method,
      text: new TextDecoder().decode(method === 8 ? inflateRawSync(payload) : payload),
    });
    at = start + compressed;
  }
  return files;
};

const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (character) => character.charCodeAt(0),
);

const doc = (body: string) => ({ title: '间隔重复', body, headingOffset: 1 });

describe('referencedImages', () => {
  it('finds the pictures a document points at, once each', () => {
    const body = [
      '[[file:journal/attachments/a.png][一]]',
      '',
      '[[file:journal/attachments/a.png][又一次]]',
      '[[file:journal/attachments/clip.mp4][不是图]]',
      '[[https://example.com][不是文件]]',
    ].join('\n');

    expect(referencedImages(body)).toEqual(['journal/attachments/a.png']);
  });
});

describe('exportToEpub', () => {
  it('starts with an uncompressed mimetype, as the format requires', async () => {
    const file = unzip(await exportToEpub(doc('正文\n')));
    const first = [...file.keys()][0];

    /*
     * A reader tells an EPUB from any other zip by the first bytes of the file,
     * which only works if the entry is first and stored.
     */
    expect(first).toBe('mimetype');
    expect(file.get('mimetype')?.method).toBe(0);
    expect(file.get('mimetype')?.text).toBe('application/epub+zip');
  });

  it('names the package the way a reader finds it', async () => {
    const file = unzip(await exportToEpub(doc('正文\n')));

    expect(file.get('META-INF/container.xml')?.text).toContain(
      'full-path="OEBPS/content.opf"',
    );
    const opf = file.get('OEBPS/content.opf')?.text ?? '';
    expect(opf).toContain('<dc:title>间隔重复</dc:title>');
    expect(opf).toContain('<dc:language>zh-CN</dc:language>');
    // EPUB 3 requires the field; the default keeps an export reproducible.
    expect(opf).toContain('<meta property="dcterms:modified">1970-01-01T00:00:00Z</meta>');
    expect(opf).toContain('<spine><itemref idref="document"/></spine>');
  });

  it('writes the document as a chapter, with the navigation beside it', async () => {
    const file = unzip(await exportToEpub(doc('* 为什么有效\n\n正文\n')));
    const chapter = file.get('OEBPS/document.xhtml')?.text ?? '';

    expect(chapter.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(chapter).toContain('xmlns="http://www.w3.org/1999/xhtml"');
    expect(chapter).toContain('<h1>间隔重复</h1>');
    // The note's own headline, shifted under the document's title.
    // With the section's own anchor on it, which is what a link lands on
    // (`ADR-0118`).
    expect(chapter).toContain('<h2 id="为什么有效">为什么有效</h2>');
    expect(file.get('OEBPS/nav.xhtml')?.text).toContain('epub:type="toc"');
  });

  it('lists the document’s own sections in the navigation', async () => {
    const file = unzip(await exportToEpub(doc('* 一节\n** 小节\n  正文\n* 二节\n')));
    const nav = file.get('OEBPS/nav.xhtml')?.text ?? '';

    /*
     * The document is the book, so the sections written inside it are what a
     * reader navigates by (`ADR-0118`) — the same list a chapter of a larger
     * book carries, and pointing at the anchors the part really has.
     */
    expect(nav).toContain('<a href="document.xhtml#一节">一节</a>');
    expect(nav).toMatch(
      /<a href="document\.xhtml#一节">一节<\/a><ol><li><a href="document\.xhtml#小节">小节<\/a><\/li><\/ol>/u,
    );
    expect(nav).toContain('<a href="document.xhtml#二节">二节</a>');
  });

  it('leaves out a section whose anchor the document spent on a block', async () => {
    const file = unzip(await exportToEpub(doc('#+NAME: 笔记\n| 甲 |\n\n* 笔记\n')));
    const chapter = file.get('OEBPS/document.xhtml')?.text ?? '';
    const nav = file.get('OEBPS/nav.xhtml')?.text ?? '';

    /*
     * A written name wins over a derived one (`ADR-0018`), so the table keeps
     * the id and the heading gets none — and a navigation row pointing at an id
     * that is not in the part is a link that does nothing.
     */
    expect(chapter.match(/id="笔记"/gu)).toHaveLength(1);
    expect(nav).not.toContain('document.xhtml#笔记');
  });

  it('packages a picture and points the chapter at it', async () => {
    const file = unzip(
      await exportToEpub(doc('[[file:journal/attachments/a.png][一张图]]\n'), {
        loadAsset: async () => ({ bytes: png, contentType: 'image/png' }),
      }),
    );

    expect(file.has('OEBPS/media/journal/attachments/a.png')).toBe(true);
    expect(file.get('OEBPS/document.xhtml')?.text).toContain(
      'src="media/journal/attachments/a.png"',
    );
    const opf = file.get('OEBPS/content.opf')?.text ?? '';
    expect(opf).toContain('href="media/journal/attachments/a.png" media-type="image/png"');
  });

  it('leaves a picture it cannot read as a link', async () => {
    const file = unzip(await exportToEpub(doc('[[file:journal/attachments/a.png][一张图]]\n')));
    const chapter = file.get('OEBPS/document.xhtml')?.text ?? '';

    expect(chapter).toContain('一张图');
    expect(chapter).not.toContain('<img');
    expect(file.size).toBe(6);
  });

  it('writes XHTML a validator accepts', async () => {
    /*
     * The HTML renderer writes the body, so its output has to be XML as well —
     * a boolean attribute with no value, or a `<br>` that does not close, is
     * valid HTML and invalid here (`ADR-0086`).
     */
    const file = unzip(
      await exportToEpub(doc('- [X] 做完了\n\n第一行\n第二行\n\n| 甲 | 乙 |\n|----+----|\n| 1 | 2 |\n')),
    );
    const chapter = file.get('OEBPS/document.xhtml')?.text ?? '';

    expect(chapter).toContain('disabled="disabled"');
    expect(chapter).toContain('checked="checked"');
    expect(chapter).toContain('<br />');
    // No unclosed void element survives into the package.
    expect(/<(br|hr|img|input)(?![^>]*\/>)/u.test(chapter)).toBe(false);
  });

  it('is the same bytes for the same document', async () => {
    const first = await exportToEpub(doc('正文\n'));
    const second = await exportToEpub(doc('正文\n'));

    expect(Array.from(first)).toEqual(Array.from(second));
  });

describe('exportBookToEpub', () => {
  const book = {
    title: '间隔重复这套东西',
    chapters: [
      { title: '为什么有效', body: '* 记忆\n  想起来的次数比读的次数重要。' },
      { title: '怎么安排', body: '三个尺度：一天、一周、一月。\n\n![[file:journal/attachments/a.png]]' },
    ],
  };

  it('makes one chapter per document, in the order they were given', async () => {
    const files = unzip(await exportBookToEpub(book));
    const opf = files.get('OEBPS/content.opf')?.text ?? '';

    expect(files.get('OEBPS/chapter-1.xhtml')?.text).toContain('为什么有效');
    expect(files.get('OEBPS/chapter-2.xhtml')?.text).toContain('怎么安排');
    // The spine is the reading order, and it is the only place that says it.
    expect([...opf.matchAll(/<itemref idref="chapter(\d+)"/gu)].map((match) => match[1])).toEqual([
      '1',
      '2',
    ]);
  });

  it('lists every chapter in the table of contents', async () => {
    const files = unzip(await exportBookToEpub(book));
    const nav = files.get('OEBPS/nav.xhtml')?.text ?? '';

    expect(nav).toContain('<h1>间隔重复这套东西</h1>');
    expect(nav).toContain('<a href="chapter-1.xhtml">为什么有效</a>');
    expect(nav).toContain('<a href="chapter-2.xhtml">怎么安排</a>');
  });

  it('nests each chapter’s own sections in the table of contents', async () => {
    const files = unzip(
      await exportBookToEpub({
        title: '一本有分节的书',
        chapters: [
          { title: '第一章', body: '* 一节\n** 小节\n  正文\n* 二节' },
          { title: '第二章', body: '没有分节的一章。' },
        ],
      }),
    );
    const nav = files.get('OEBPS/nav.xhtml')?.text ?? '';

    /*
     * The sections are what a reader looks for inside a chapter, and the links
     * point at the anchors the chapter parts carry (`ADR-0118`).
     */
    expect(nav).toContain('<a href="chapter-1.xhtml#一节">一节</a>');
    expect(nav).toContain('<a href="chapter-1.xhtml#小节">小节</a>');
    // Nested inside its parent rather than beside it.
    expect(nav).toMatch(
      /<a href="chapter-1\.xhtml#一节">一节<\/a><ol><li><a href="chapter-1\.xhtml#小节">小节<\/a><\/li><\/ol>/u,
    );
    expect(nav).toContain('<a href="chapter-1.xhtml#二节">二节</a>');
    // A chapter with no sections contributes no list of its own.
    expect(nav).not.toContain('chapter-2.xhtml#');
    // The anchors are really there, or the links above are decoration.
    const chapter = files.get('OEBPS/chapter-1.xhtml')?.text ?? '';
    expect(chapter).toContain('id="一节"');
    expect(chapter).toContain('id="小节"');
  });

  it('opens on a title page, and says how much of a book it is', async () => {
    const files = unzip(await exportBookToEpub(book, { modified: new Date('2026-09-16T02:00:00Z') }));
    const cover = files.get('OEBPS/titlepage.xhtml')?.text ?? '';
    const opf = files.get('OEBPS/content.opf')?.text ?? '';

    expect(cover).toContain('epub:type="titlepage"');
    expect(cover).toContain('<h1>间隔重复这套东西</h1>');
    expect(cover).toContain('共 2 篇');
    // The date appears because the caller said when; it is not read from a clock,
    // so the same notes still export to the same bytes (`ADR-0085`).
    expect(cover).toContain('<p>2026-09-16</p>');
    expect(opf).toContain('<item id="titlepage" href="titlepage.xhtml"');
    expect((opf.match(/<itemref idref="titlepage"\/>/gu) ?? []).length).toBe(1);
    // The title page is the first thing the book opens on.
    expect(opf.indexOf('idref="titlepage"')).toBeLessThan(opf.indexOf('idref="chapter1"'));
  });

  it('does not read a clock for the title page', async () => {
    const files = unzip(await exportBookToEpub(book));
    const cover = files.get('OEBPS/titlepage.xhtml')?.text ?? '';

    // The date appears only when the caller said when, so the same notes still
    // export to the same bytes (`ADR-0085`).
    expect(cover).toContain('共 2 篇');
    expect(/<p>\d{4}-/u.test(cover)).toBe(false);
  });

  it('asks a reader to start each chapter on a fresh screen', async () => {
    const files = unzip(await exportBookToEpub(book));
    const styles = files.get('OEBPS/style.css')?.text ?? '';

    // A hint, not a layout: a reader that ignores it loses only blank space.
    expect(styles).toContain('section[epub|type="chapter"]');
    expect(styles).toContain('page-break-before: always');
  });

  it('starts the headings inside a chapter one level in', async () => {
    const files = unzip(await exportBookToEpub(book));

    // The chapter's title is its `<h1>`, so a `*` section is an `<h2>` under it.
    const chapter = files.get('OEBPS/chapter-1.xhtml')?.text ?? '';
    expect(chapter).toContain('<h1>为什么有效</h1>');
    expect(chapter).toContain('<h2 id="记忆">记忆</h2>');
  });

  it('packages a picture once, however many chapters point at it', async () => {
    const shared = { title: '两处', body: '![[file:journal/attachments/a.png]]' };
    const files = unzip(
      await exportBookToEpub(
        { title: '书', chapters: [shared, { ...shared, title: '又一处' }] },
        { loadAsset: async () => ({ bytes: png, contentType: 'image/png' }) },
      ),
    );
    const opf = files.get('OEBPS/content.opf')?.text ?? '';

    expect(files.has('OEBPS/media/journal/attachments/a.png')).toBe(true);
    expect([...opf.matchAll(/id="image\d+"/gu)]).toHaveLength(1);
    // Each chapter points at the part beside it, which is the same string.
    expect(files.get('OEBPS/chapter-1.xhtml')?.text).toContain('src="media/journal/attachments/a.png"');
    expect(files.get('OEBPS/chapter-2.xhtml')?.text).toContain('src="media/journal/attachments/a.png"');
  });

  it('is the same bytes for the same book, so two exports can be diffed', async () => {
    const first = await exportBookToEpub(book);
    const second = await exportBookToEpub(book);

    expect([...first]).toEqual([...second]);
  });

  it('is still a valid package when the book has no chapters', async () => {
    const files = unzip(await exportBookToEpub({ title: '空书', chapters: [] }));

    expect(files.get('mimetype')?.text).toBe('application/epub+zip');
    // A book with no chapters still opens on its title page (`ADR-0118`).
    expect(files.get('OEBPS/content.opf')?.text).toContain(
      '<spine><itemref idref="titlepage"/></spine>',
    );
  });
});

/*
 * A cover is a picture the document names (`ADR-0199`). What matters is that it
 * is read like every other attachment — one part, its own bytes, its label when
 * the bytes are not there — and that a book opens on it.
 */
describe('a book’s cover', () => {
  const reader = { loadAsset: async () => ({ bytes: png, contentType: 'image/png' }) };
  /** The book the other tests in this file use, with a cover on its first chapter. */
  const book = {
    title: '间隔重复这套东西',
    chapters: [
      { title: '为什么有效', body: '正文\n' },
      { title: '怎么安排', body: '正文\n' },
    ],
  };

  it('opens a document on the cover it names', async () => {
    const files = unzip(
      await exportToEpub(doc('#+COVER: [[file:journal/attachments/封面.png]]\n\n正文\n'), reader),
    );
    const opf = files.get('OEBPS/content.opf')?.text ?? '';
    const cover = files.get('OEBPS/cover.xhtml')?.text ?? '';

    expect(cover).toContain('epub:type="cover"');
    expect(cover).toContain('<img src="media/journal/attachments/封面.png"');
    /*
     * One manifest item per file, marked as the cover (`properties="cover-image"`,
     * EPUB 3's own way of saying which picture opens the book). A second item
     * pointing at the same picture is what EPUBCheck calls `OPF-074`, which the
     * probe in `scripts/book-cover-probe.mjs` runs into when the rule is broken.
     */
    expect(opf).toContain(
      'href="media/journal/attachments/封面.png" media-type="image/png" properties="cover-image"',
    );
    expect(opf.indexOf('<itemref idref="cover"/>')).toBeLessThan(opf.indexOf('idref="document"'));
    // The picture is a part of the book, once, with the bytes it was read with.
    expect(files.has('OEBPS/media/journal/attachments/封面.png')).toBe(true);
    expect([...opf.matchAll(/properties="cover-image"/gu)]).toHaveLength(1);
  });

  it('takes the cover from the first chapter that names one', async () => {
    const files = unzip(
      await exportBookToEpub(
        {
          title: '书',
          chapters: [
            { title: '一', body: '没有封面的一章' },
            { title: '二', body: '#+COVER: [[file:journal/attachments/b.png]]' },
            { title: '三', body: '#+COVER: [[file:journal/attachments/c.png]]' },
          ],
        },
        reader,
      ),
    );
    const cover = files.get('OEBPS/cover.xhtml')?.text ?? '';

    // The first chapter in reading order answers for the book; the second one's
    // cover is not a second cover.
    expect(cover).toContain('media/journal/attachments/b.png');
    expect(files.has('OEBPS/media/journal/attachments/c.png')).toBe(false);
    expect(files.get('OEBPS/content.opf')?.text).toContain(
      '<spine><itemref idref="cover"/><itemref idref="titlepage"/>',
    );
  });

  it('draws the label when the picture cannot be read', async () => {
    /*
     * The same rule a picture inside the text follows (`ADR-0086`): what cannot
     * be read keeps the author's words. A cover the author asked for is not
     * dropped silently because a file moved.
     */
    const files = unzip(
      await exportToEpub(doc('#+COVER: [[file:journal/attachments/gone.png][去年那一本]]\n\n正文\n'), {
        loadAsset: async () => null,
      }),
    );
    const cover = files.get('OEBPS/cover.xhtml')?.text ?? '';

    expect(cover).toContain('<p>去年那一本</p>');
    expect(cover).not.toContain('<img');
    expect(files.has('OEBPS/media/journal/attachments/gone.png')).toBe(false);
    // And a page with no picture declares no cover image.
    expect(files.get('OEBPS/content.opf')?.text).not.toContain('cover-image');
  });

  it('keeps one part when the body already points at the cover', async () => {
    const body = [
      '#+COVER: [[file:journal/attachments/a.png]]',
      '',
      '照片：[[file:journal/attachments/a.png]]',
    ].join('\n');
    const files = unzip(await exportToEpub(doc(body), reader));
    const opf = files.get('OEBPS/content.opf')?.text ?? '';

    // The archive cannot hold the same path twice, and a reader wants one
    // picture either way.
    expect([...files.keys()].filter((name) => name === 'OEBPS/media/journal/attachments/a.png')).toHaveLength(
      1,
    );
    expect([...opf.matchAll(/id="image\d+"/gu)]).toHaveLength(1);
    // And that one item is the one that says it is the cover.
    expect([...opf.matchAll(/properties="cover-image"/gu)]).toHaveLength(1);
  });

  it('adds nothing at all to a book that names no cover', async () => {
    const files = unzip(await exportBookToEpub(book, reader));

    expect(files.has('OEBPS/cover.xhtml')).toBe(false);
    expect(files.get('OEBPS/content.opf')?.text).not.toContain('cover');
  });
});
});
