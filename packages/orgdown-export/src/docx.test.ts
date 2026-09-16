import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { exportToDocx } from './docx';

/** Reads the parts of a package, the way a reader would. */
const parts = (archive: Uint8Array): Map<string, string> => {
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
      new TextDecoder().decode(method === 8 ? inflateRawSync(payload) : payload),
    );
    at = start + compressed;
  }
  return files;
};

const doc = (body: string) => ({ title: '间隔重复', body, headingOffset: 1 });

describe('exportToDocx', () => {
  it('makes a package a reader can open', async () => {
    const file = parts(await exportToDocx(doc('正文\n')));

    // The four parts every Word file has, and the two this one adds.
    expect([...file.keys()]).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        '_rels/.rels',
        'word/document.xml',
        'word/styles.xml',
        'word/numbering.xml',
        'word/_rels/document.xml.rels',
      ]),
    );
    expect(file.get('word/document.xml')).toContain('<w:body>');
  });

  it('writes the title and the headings as Word headings', async () => {
    const xml = parts(await exportToDocx(doc('* 为什么有效\n\n正文\n'))).get('word/document.xml');

    expect(xml).toContain('<w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">间隔重复</w:t>');
    // A note's `* Heading` is the second level of the exported document.
    expect(xml).toContain('<w:pStyle w:val="Heading2"/>');
    expect(xml).toContain('为什么有效');
  });

  it('writes lists as Word lists, and checkboxes as marks', async () => {
    const xml = parts(
      await exportToDocx(doc('- 一\n- [X] 二\n\n1. 甲\n')),
    ).get('word/document.xml');

    expect(xml).toContain('<w:numId w:val="1"/>');
    expect(xml).toContain('<w:numId w:val="2"/>');
    expect(xml).toContain('☒');
  });

  it('writes a table with a header row', async () => {
    const xml = parts(
      await exportToDocx(doc('| 名字 | 数量 |\n|------+------|\n| 甲 | 1 |\n')),
    ).get('word/document.xml') ?? '';

    expect(xml).toContain('<w:tbl>');
    // Two columns, two rows, and the first row is bold.
    expect(xml.match(/<w:tr>/gu)).toHaveLength(2);
    expect(xml.match(/<w:b\/>/gu)?.length).toBeGreaterThanOrEqual(2);
  });

  it('turns inline markup into runs', async () => {
    /*
     * The markers need the boundaries Org requires (`PRE MARKER CONTENTS MARKER
     * POST`): `*粗*、` is not emphasis, because `、` is not a post character —
     * the tokenizer follows the syntax, and so does this renderer.
     */
    const xml = parts(
      await exportToDocx(doc('这是 *粗* 和 /斜/ 与 =代码=。\n')),
    ).get('word/document.xml');

    expect(xml).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve">粗</w:t>');
    expect(xml).toContain('<w:rPr><w:i/></w:rPr><w:t xml:space="preserve">斜</w:t>');
    expect(xml).toContain('<w:rPr><w:rStyle w:val="Mono"/></w:rPr><w:t xml:space="preserve">代码</w:t>');
    // The markers are punctuation, not text.
    expect(xml).not.toContain('*粗*');
  });

  it('makes a URL somebody typed as itself a hyperlink too', async () => {
    // The same rule as the written form (`ADR-0211`): a URL in a sentence is a
    // link, and the sentence's punctuation stays out of it.
    const file = parts(await exportToDocx(doc('见 https://example.com/a, 就这么简单\n')));
    const xml = file.get('word/document.xml') ?? '';
    const rels = file.get('word/_rels/document.xml.rels') ?? '';

    expect(xml).toContain('<w:hyperlink r:id="rId10">');
    expect(xml).toContain('>https://example.com/a</w:t>');
    expect(rels).toContain('Target="https://example.com/a" TargetMode="External"');
  });

  it('makes a safe link a hyperlink, and leaves the rest as words', async () => {
    const file = parts(
      await exportToDocx(doc('[[https://example.com][站点]] 和 [[file:notes/a.org][一篇笔记]]\n')),
    );
    const xml = file.get('word/document.xml') ?? '';
    const rels = file.get('word/_rels/document.xml.rels') ?? '';

    expect(xml).toContain('<w:hyperlink r:id="rId10">');
    expect(rels).toContain('Target="https://example.com" TargetMode="External"');
    // Word cannot open it, so it stays the label: a link nobody can follow is
    // worse than the words.
    expect(xml).toContain('一篇笔记');
    expect(rels).not.toContain('notes/a.org');
  });

  it('embeds a picture the caller can read', async () => {
    // A 1×1 PNG, so the size can be read from the file itself.
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      (character) => character.charCodeAt(0),
    );
    const file = parts(
      await exportToDocx(doc('[[file:journal/attachments/a.png][图]]\n'), {
        loadAsset: async () => ({ bytes: png, contentType: 'image/png' }),
      }),
    );

    expect(file.get('[Content_Types].xml')).toContain('ContentType="image/png"');
    expect(file.has('word/media/image20.png')).toBe(true);
    expect(file.get('word/document.xml')).toContain('<w:drawing>');
    expect(file.get('word/_rels/document.xml.rels')).toContain('media/image20.png');
  });

  it('keeps a picture as its label when nothing can read the file', async () => {
    const xml = parts(
      await exportToDocx(doc('[[file:journal/attachments/a.png][图]]\n')),
    ).get('word/document.xml');

    expect(xml).toContain('图');
    expect(xml).not.toContain('<w:drawing>');
  });

  it('escapes what it writes', async () => {
    const xml = parts(await exportToDocx(doc('a < b & c > d\n'))).get('word/document.xml');

    expect(xml).toContain('a &lt; b &amp; c &gt; d');
  });

  it('leaves a drawer out: it is metadata, not prose', async () => {
    const xml = parts(
      await exportToDocx(doc('正文\n:PROPERTIES:\n:ID: x\n:END:\n')),
    ).get('word/document.xml');

    expect(xml).toContain('正文');
    expect(xml).not.toContain(':PROPERTIES:');
  });

  it('writes an include that could not be expanded, rather than dropping it', async () => {
    /*
     * `ADR-0169`: a keyword that reached the renderer is metadata — except
     * `#+INCLUDE:`, which means content. A Word file quietly missing the
     * paragraph the author embedded is the failure this prevents.
     */
    const xml = parts(
      await exportToDocx(doc('开头。\n#+INCLUDE: "notes/gone.org"\n#+ATTR_HTML: :width 100\n')),
    ).get('word/document.xml');

    expect(xml).toContain('#+INCLUDE:');
    expect(xml).not.toContain('#+ATTR_HTML');
  });

  it('is the same bytes for the same document', async () => {
    const first = await exportToDocx(doc('正文\n'));
    const second = await exportToDocx(doc('正文\n'));

    expect(Array.from(first)).toEqual(Array.from(second));
  });

  /*
   * Bookmarks and their sibling `#+TOC:` (`ADR-0118`, `ADR-0155`): a heading is a
   * place inside the document that something can point at, and a document that
   * asks for a contents list gets rows that land on them.
   */
  describe('bookmarks and #+TOC:', () => {
    it('gives every heading a bookmark Word will accept', async () => {
      const file = parts(await exportToDocx(doc('* 周报 2026-09\n\n正文。\n')));
      const document = file.get('word/document.xml') ?? '';

      /*
       * Our anchor is `周报-2026-09`; Word's own rule for a bookmark name is
       * letters, digits and underscores — so the name is mangled, deterministically,
       * and it is still the heading's own name rather than a counter.
       */
      expect(document).toContain('w:bookmarkStart');
      expect(document).toMatch(/w:name="_周报_2026_09"/u);
    });

    it('writes a contents list whose rows link to those bookmarks', async () => {
      const file = parts(
        await exportToDocx(doc('#+TOC: 2\n\n* 一\n\n** 二\n\n*** 三\n')),
      );
      const document = file.get('word/document.xml') ?? '';

      expect(document).toContain('目录');
      // Rows are internal links, not relationship links: nothing to fetch.
      expect(document).toMatch(/<w:hyperlink w:anchor="_一">/u);
      expect(document).toMatch(/<w:hyperlink w:anchor="_二">/u);
      expect(document).not.toMatch(/<w:hyperlink w:anchor="_三">/u);
      // A section inside a section is indented one step, as in every other list.
      expect(document).toContain('<w:ind w:left="720"/>');
    });

    it('says nothing when the document asked for no list', async () => {
      const document = parts(await exportToDocx(doc('* 一\n\n正文。\n'))).get('word/document.xml');

      expect(document).not.toContain('目录');
      // The bookmark is still there: it belongs to the heading, not to the list.
      expect(document).toMatch(/w:name="_一"/u);
    });

    it('keeps two headings that reduce to the same name apart', async () => {
      const document = parts(
        await exportToDocx(doc('* 周报 2026-09\n\n* 周报-2026-09\n')),
      ).get('word/document.xml');

      expect(document).toMatch(/w:name="_周报_2026_09_2"/u);
    });

    it('lists the captioned tables, linking to the ones that carry a name', async () => {
      const document = parts(
        await exportToDocx(
          doc(
            [
              '#+TOC: tables',
              '',
              '#+NAME: 训练',
              '#+CAPTION: 训练记录',
              '| a |',
              '',
              '#+CAPTION: 没有名字的一张',
              '| b |',
            ].join('\n'),
          ),
        ),
      ).get('word/document.xml') ?? '';

      expect(document).toContain('表格');
      // The named one is a real Word link, and its table is where the link lands
      // (`ADR-0200`): a word-processor reader can follow this row.
      expect(document).toMatch(/<w:hyperlink w:anchor="_训练">.+?表格 1: 训练记录<\/w:t>.+?<\/w:hyperlink>/u);
      expect(document).toMatch(/<w:bookmarkStart w:id="[^"]*" w:name="_训练"\/>/u);
      // The one with no address keeps the row and gets no link, as in the other
      // three backends.
      expect(document).toContain('表格 2: 没有名字的一张');
      expect([...document.matchAll(/<w:hyperlink w:anchor=/gu)]).toHaveLength(1);
      expect(document).not.toContain('目录');
    });

    it('gives a named source block a bookmark its listing row points at', async () => {
      const document = parts(
        await exportToDocx(
          doc(
            [
              '#+TOC: listings',
              '',
              '#+NAME: 例子',
              '#+CAPTION: 一段代码',
              '#+BEGIN_SRC js',
              'const a = 1;',
              '#+END_SRC',
            ].join('\n'),
          ),
        ),
      ).get('word/document.xml') ?? '';

      expect(document).toMatch(/<w:hyperlink w:anchor="_例子">.+?代码 1: 一段代码<\/w:t>.+?<\/w:hyperlink>/u);
      expect(document).toMatch(/<w:bookmarkStart w:id="[^"]*" w:name="_例子"\/>/u);
    });

    it('makes a named paragraph a place a cross-reference can reach', async () => {
      const document = parts(
        await exportToDocx(doc(['#+NAME: 那句话', '每次想起来都在加固那条路径。'].join('\n'))),
      ).get('word/document.xml') ?? '';

      expect(document).toMatch(/<w:bookmarkStart w:id="[^"]*" w:name="_那句话"\/>/u);
    });

    it('gives no bookmark to a name with nothing under it', async () => {
      // A bookmark nothing can land on is the row that goes nowhere, one layer
      // down (`ADR-0118`, `ADR-0200`).
      const document = parts(await exportToDocx(doc(['#+NAME: 空', '', '正文。'].join('\n'))))
        .get('word/document.xml') ?? '';

      // The name above a blank line belongs to the paragraph below it, so the
      // bookmark is there; a `#+NAME:` with nothing anywhere after it is not.
      expect(document).toMatch(/w:name="_空"/u);
      const empty = parts(await exportToDocx(doc('#+NAME: 只有名字\n'))).get('word/document.xml') ?? '';
      expect(empty).not.toMatch(/w:name="_只有名字"/u);
    });
  });

  it('turns a `[[name]]` reference into a link to the block', async () => {
    /*
     * `[[名字]]` and `((名字))` are Org's own way of pointing at a `#+NAME:`
     * block (`ADR-0018`). HTML and Markdown have linked them for a while; Word
     * copied the words, which is the last place the four backends disagreed
     * about what a name means (`ADR-0203`).
     */
    const body = [
      '#+NAME: 那句话',
      '每次想起来都在加固那条路径。',
      '',
      '正文里引用它：[[那句话][见那句]]。',
    ].join('\n');
    const document = parts(await exportToDocx(doc(body))).get('word/document.xml') ?? '';

    expect(document).toMatch(/<w:bookmarkStart w:id="[^"]*" w:name="_那句话"\/>/u);
    expect(document).toContain('<w:hyperlink w:anchor="_那句话">');
    // The description is what the reader sees; the name is only plumbing.
    expect(document).toContain('见那句');
  });

  it('turns a `((name))` reference into the same link', async () => {
    const body = ['#+NAME: 那句话', '每次想起来都在加固那条路径。', '', '短一点：((那句话))。'].join(
      '\n',
    );
    const document = parts(await exportToDocx(doc(body))).get('word/document.xml') ?? '';

    expect(document).toContain('<w:hyperlink w:anchor="_那句话">');
    // The parentheses are Org's punctuation, not the reader's text.
    expect(document).not.toContain('((那句话))');
  });

  it('leaves a reference to a name this document does not declare as words', async () => {
    const document =
      parts(await exportToDocx(doc('一句旁白 ((不是名字)) 和一条 [[也没有]] 链接。'))).get(
        'word/document.xml',
      ) ?? '';

    expect(document).not.toContain('<w:hyperlink w:anchor=');
    expect(document).toContain('((不是名字))');
    // An unresolved link keeps the words it was written with — Org shows the
    // label rather than the brackets, and this renderer has always agreed.
    expect(document).toContain('也没有');
  });
});
