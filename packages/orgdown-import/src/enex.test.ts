import { describe, expect, it } from 'vitest';
import { readEnex } from './enex.ts';

/** One notebook, as Evernote exports it: two notes, one with a picture. */
const EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export3.dtd">
<en-export export-date="20260915T120000Z" application="Evernote" version="10.0">
  <note>
    <title>间隔重复</title>
    <created>20260914T093000Z</created>
    <updated>20260914T101500Z</updated>
    <tag>读书</tag>
    <tag>方法</tag>
    <content>
      <![CDATA[<?xml version="1.0" encoding="UTF-8"?>
      <!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd">
      <en-note><h1>为什么有效</h1><div>忘记不是失败，是<b>安排</b>才是难点。</div><ul><li>一天</li><li>一周</li></ul></en-note>]]>
    </content>
  </note>
  <note>
    <title>一张图 &amp; 一段话</title>
    <created>20260915T080000Z</created>
    <content><![CDATA[<en-note><div>看图。</div><en-media type="image/png" hash="abc"/></en-note>]]></content>
    <resource>
      <data encoding="base64">iVBORw0KGgo=</data>
      <mime>image/png</mime>
      <resource-attributes><file-name>白板.png</file-name></resource-attributes>
    </resource>
  </note>
</en-export>
`;

describe('readEnex', () => {
  it('reads every note in one export, in document order', () => {
    const notes = readEnex(EXPORT);

    expect(notes.map((entry) => entry.note.title)).toEqual(['间隔重复', '一张图 & 一段话']);
  });

  it('turns ENML into Org through the HTML reader', () => {
    const [first] = readEnex(EXPORT);

    // Headings, bold and lists arrive the way they do from any other HTML.
    expect(first?.note.body).toContain('* 为什么有效');
    expect(first?.note.body).toContain('*安排*');
    expect(first?.note.body).toContain('- 一天');
  });

  it('keeps the tags and the created date it was told', () => {
    const [first] = readEnex(EXPORT);

    expect(first?.tags).toEqual(['读书', '方法']);
    expect(first?.created).toBe('20260914T093000Z');
  });

  it('carries a picture out of the export, and links it at the foot of the note', () => {
    /*
     * An Evernote attachment is base64 inside the file (`ADR-0106`): the reader
     * decodes it, the note links it the way any note links a file, and the
     * import writes it beside the note exactly as it writes a folder's picture.
     */
    const [, second] = readEnex(EXPORT);

    expect(second?.note.assets).toHaveLength(1);
    expect(second?.note.assets?.[0]?.name).toBe('白板.png');
    expect(second?.note.assets?.[0]?.path).toBe('attachments/白板.png');
    // `iVBORw0KGgo=` is the first eight bytes of every PNG.
    expect([...(second?.note.assets?.[0]?.bytes ?? [])]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(second?.note.body).toContain('[[attachments/白板.png][白板.png]]');
    // Nothing is left to report: the file came with the note.
    expect(second?.note.kept).not.toContainEqual(
      expect.objectContaining({ reason: 'packed' }),
    );
  });

  it('decodes the entities an exporter leaves in a title', () => {
    expect(readEnex(EXPORT)[1]?.note.title).toBe('一张图 & 一段话');
  });

  it('has nothing to say about a file that is not an export', () => {
    expect(readEnex('')).toEqual([]);
    expect(readEnex('<html><body>not an export</body></html>')).toEqual([]);
  });

  it('reads a note with no content as an empty note rather than as XML', () => {
    const empty = readEnex('<en-export><note><title>空的</title></note></en-export>');

    expect(empty).toHaveLength(1);
    expect(empty[0]?.note.body).toBe('');
  });
});
