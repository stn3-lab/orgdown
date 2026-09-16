import { describe, expect, it } from 'vitest';
import { docxToOrg } from './docx';
import { archiveOf } from './zip-fixture';

/** The smallest packages the reader has to cope with, built part by part. */
const docxOf = (parts: {
  readonly document: string;
  readonly styles?: string;
  readonly numbering?: string;
  readonly relationships?: string;
  readonly core?: string;
}): Uint8Array =>
  archiveOf([
    { path: '[Content_Types].xml', text: '<Types/>' },
    { path: 'word/document.xml', text: `<w:document>${parts.document}</w:document>` },
    ...(parts.styles === undefined ? [] : [{ path: 'word/styles.xml', text: parts.styles }]),
    ...(parts.numbering === undefined
      ? []
      : [{ path: 'word/numbering.xml', text: parts.numbering }]),
    ...(parts.relationships === undefined
      ? []
      : [{ path: 'word/_rels/document.xml.rels', text: parts.relationships }]),
    ...(parts.core === undefined ? [] : [{ path: 'docProps/core.xml', text: parts.core }]),
  ]);

/** A paragraph with one run of text. */
const paragraph = (text: string, properties = ''): string =>
  `<w:p>${properties}<w:r><w:t>${text}</w:t></w:r></w:p>`;

/** A style table with the names Word gives its headings. */
const STYLES = [
  '<w:styles>',
  '<w:style w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>',
  '<w:style w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>',
  '<w:style w:styleId="Quote"><w:name w:val="Quote"/><w:outlineLvl w:val="3"/></w:style>',
  '<w:style w:styleId="Title"><w:name w:val="Title"/></w:style>',
  '</w:styles>',
].join('');

describe('reading a Word file', () => {
  it('reads a heading the way Word names one', async () => {
    const note = await docxToOrg(
      docxOf({
        styles: STYLES,
        document: paragraph('为什么有效', '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'),
      }),
    );

    expect(note.body).toBe('* 为什么有效');
    // No `#+TITLE:` in the package, so the first heading names the note.
    expect(note.title).toBe('为什么有效');
  });

  it('reads a heading Word wrote as an outline level', async () => {
    // `w:outlineLvl` is 0-based, and it is the level Word's navigation pane uses.
    const note = await docxToOrg(
      docxOf({ document: paragraph('细一层', '<w:pPr><w:outlineLvl w:val="2"/></w:pPr>') }),
    );

    expect(note.body).toBe('*** 细一层');
  });

  it('keeps paragraphs apart, and keeps the title the package carries', async () => {
    const note = await docxToOrg(
      docxOf({
        core: '<cp:coreProperties><dc:title>间隔重复</dc:title></cp:coreProperties>',
        document: `${paragraph('第一段')}${paragraph('第二段')}`,
      }),
    );

    expect(note.title).toBe('间隔重复');
    expect(note.body).toBe('第一段\n\n第二段');
  });

  it('reads the formatting of a run, with the spaces outside the markers', async () => {
    const note = await docxToOrg(
      docxOf({
        document:
          '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t> 粗 </w:t></w:r>' +
          '<w:r><w:rPr><w:i/></w:rPr><w:t>斜</w:t></w:r>' +
          '<w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>下划线</w:t></w:r>' +
          '<w:r><w:rPr><w:strike/></w:rPr><w:t>删除</w:t></w:r></w:p>',
      }),
    );

    // Org needs a space before an opening marker, so a run's own spaces stay
    // outside them — and the paragraph's edges are trimmed like any other.
    expect(note.body).toBe('*粗* /斜/_下划线_+删除+');
  });

  it('ignores formatting a later run switched off again', async () => {
    const note = await docxToOrg(
      docxOf({
        document:
          '<w:p><w:r><w:rPr><w:b w:val="0"/></w:rPr><w:t>不是粗体</w:t></w:r></w:p>',
      }),
    );

    expect(note.body).toBe('不是粗体');
  });

  it('reads bullets and numbers as `numbering.xml` says, counting as Word did', async () => {
    const numbering = [
      '<w:numbering>',
      '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>',
      '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>',
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>',
      '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>',
      '</w:numbering>',
    ].join('');
    const item = (text: string, numId: string, ilvl: string): string =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;

    const note = await docxToOrg(
      docxOf({
        numbering,
        document: `${item('一', '1', '0')}${item('内', '1', '1')}${item('甲', '2', '0')}${item('乙', '2', '0')}${item('再一层', '1', '0')}`,
      }),
    );

    /*
     * The counter is Word's: one per level, and it restarts where Word restarts
     * — a new numbering, or a level that goes back up (`ADR-0091`). Org does not
     * renumber a list when it draws one, so the positions have to be written.
     */
    expect(note.body).toBe('- 一\n  - 内\n1. 甲\n2. 乙\n- 再一层');
  });

  it('reads a table, with a rule row only when Word marked a header', async () => {
    const cell = (text: string): string => `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
    const header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${cell('名字')}${cell('数量')}</w:tr>`;
    const body = `<w:tr>${cell('甲')}${cell('1')}</w:tr>`;

    const note = await docxToOrg(docxOf({ document: `<w:tbl>${header}${body}</w:tbl>` }));
    const plain = await docxToOrg(docxOf({ document: `<w:tbl>${body}${body}</w:tbl>` }));

    expect(note.body).toBe('| 名字 | 数量 |\n|---+---|\n| 甲 | 1 |');
    // Without `w:tblHeader` this reader invents no header: Word did not say.
    expect(plain.body).toBe('| 甲 | 1 |\n| 甲 | 1 |');
  });

  it('keeps a link a reader can follow, and leaves the rest as words', async () => {
    const relationships = [
      '<Relationships>',
      '<Relationship Id="rId5" Type="…/hyperlink" Target="https://example.com" TargetMode="External"/>',
      '<Relationship Id="rId6" Type="…/hyperlink" Target="file:///C:/notes/a.org" TargetMode="External"/>',
      '</Relationships>',
    ].join('');
    const link = (id: string, text: string): string =>
      `<w:hyperlink r:id="${id}"><w:r><w:t>${text}</w:t></w:r></w:hyperlink>`;
    const words = (text: string): string => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;

    const note = await docxToOrg(
      docxOf({
        relationships,
        document: `<w:p>${link('rId5', '站点')}${words(' 和 ')}${link('rId6', '一篇笔记')}</w:p>`,
      }),
    );

    // Word's own address for a file on somebody's disk is not a link a reader
    // here can follow, so the words stay.
    expect(note.body).toBe('[[https://example.com][站点]] 和 一篇笔记');
  });

  it('reports a picture rather than pretending the document had none', async () => {
    const note = await docxToOrg(
      docxOf({
        document:
          '<w:p><w:r><w:t>看图</w:t></w:r><w:r><w:drawing><a:blip r:embed="rId9"/></w:drawing></w:r></w:p>',
      }),
    );

    expect(note.body).toBe('看图');
    expect(note.kept).toHaveLength(1);
    expect(note.kept[0]?.reason).toBe('packed');
  });

  it('decodes what the package wrote as entities', async () => {
    const note = await docxToOrg(docxOf({ document: paragraph('a &amp; b &#8212; c') }));

    expect(note.body).toBe('a & b — c');
  });

  it('says so when the file is not a Word document at all', async () => {
    const note = await docxToOrg(archiveOf([{ path: 'word/other.xml', text: '<x/>' }]));

    expect(note.body).toBe('');
    expect(note.kept[0]?.text).toContain('不是一个 Word 文档');
  });

  it('reads a stored part as happily as a deflated one', async () => {
    // A package written by something other than Word may store its parts.
    const archive = archiveOf([
      { path: 'word/document.xml', text: '<w:document><w:p><w:r><w:t>甲</w:t></w:r></w:p></w:document>', store: true },
    ]);

    expect((await docxToOrg(archive)).body).toBe('甲');
  });
});
