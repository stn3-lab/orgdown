import { describe, expect, it } from 'vitest';
import { opmlToOrg } from './opml';

describe('turning an OPML outline into a note', () => {
  it('turns how deep an outline sits into how many stars a heading gets', () => {
    /*
     * The one import with nothing to interpret: OPML *is* a tree, which is what
     * an Org document is, so the nesting is the whole conversion.
     */
    const opml =
      '<opml><body>' +
      '<outline text="读书"><outline text="方法"><outline text="间隔重复"/></outline></outline>' +
      '<outline text="工作"/>' +
      '</body></opml>';

    expect(opmlToOrg(opml).body).toBe('* 读书\n** 方法\n*** 间隔重复\n* 工作');
  });

  it('reads a note under a heading as its body', () => {
    // `_note` is OPML's own convention for the text belonging to an outline.
    const opml = '<outline text="复盘" _note="先写结论，再写过程。"/>';

    expect(opmlToOrg(opml).body).toBe('* 复盘\n先写结论，再写过程。');
  });

  it('keeps a feed or a page as a link, because that is the content', () => {
    const opml =
      '<outline text="订阅">' +
      '<outline text="博客" type="rss" xmlUrl="https://example.com/feed.xml" htmlUrl="https://example.com/"/>' +
      '</outline>';

    expect(opmlToOrg(opml).body).toBe(
      '* 订阅\n** 博客\n[[https://example.com/feed.xml]]\n[[https://example.com/]]',
    );
  });

  it('takes the title from the head, and decodes what it is written with', () => {
    const opml =
      '<opml><head><title>我的大纲 &amp; 更多</title></head>' +
      '<body><outline text="A"/></body></opml>';

    expect(opmlToOrg(opml).title).toBe('我的大纲 & 更多');
    expect(opmlToOrg(opml).body).toBe('* A');
  });

  it('accepts `title` where a writer used it instead of `text`', () => {
    expect(opmlToOrg('<outline title="用别的名字写标题"/>').body).toBe('* 用别的名字写标题');
  });

  it('writes no heading for an outline that names nothing, and keeps its depth', () => {
    /*
     * A row with no `text` is not navigation, so no heading is written for it —
     * but it is still an element the file put the next one *inside*, and the
     * stars say where a heading sits rather than how important it is. Inventing
     * a level here would be the converter disagreeing with the tree it read.
     */
    const opml = '<outline><outline text="孩子"/></outline>';

    expect(opmlToOrg(opml).body).toBe('** 孩子');
  });

  it('reads a self-closing element as a leaf, and a closed one as a branch', () => {
    /*
     * `<outline text="A"><outline text="B"/></outline>` nests B inside A; the
     * second element is a leaf, so nothing written after it goes deeper.
     */
    const opml = '<outline text="A"><outline text="B"/></outline><outline text="C"/>';

    expect(opmlToOrg(opml).body).toBe('* A\n** B\n* C');
  });

  it('reports an attribute it does not read, once for the document', () => {
    const opml =
      '<outline text="一" custom-id="x"/><outline text="二" custom-id="y"/>';
    const note = opmlToOrg(opml);

    // Reporting it twice would be the same sentence printed twice.
    expect(note.kept).toHaveLength(1);
    expect(note.kept[0]?.reason).toBe('html');
    expect(note.kept[0]?.text).toContain('custom-id');
    expect(note.body).toBe('* 一\n* 二');
  });

  it('says nothing about the attributes that are the outline', () => {
    // `type`, `text` and `_note` are read (or in `type`'s case, expected), so a
    // document that only uses them has nothing to report.
    expect(opmlToOrg('<outline text="A" type="rss" _note="正文"/>').kept).toEqual([]);
  });

  it('leaves the whitespace between elements alone', () => {
    // Indented OPML is the common shape; the text between outlines is layout.
    const opml = '<opml>\n  <body>\n    <outline text="A"/>\n  </body>\n</opml>\n';

    expect(opmlToOrg(opml).body).toBe('* A');
  });

  it('is a note with no title when the file never said one', () => {
    expect(opmlToOrg('<outline text="A"/>').title).toBe('');
  });
});
