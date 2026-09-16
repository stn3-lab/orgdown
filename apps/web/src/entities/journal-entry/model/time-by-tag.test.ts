import { describe, expect, it } from 'vitest';
import { timeByTag, timeByTagCsv, UNTAGGED } from './time-by-tag';

describe('where recorded time went, by tag', () => {
  it('adds each document’s minutes to every tag it carries', () => {
    /*
     * `ADR-0184`: an hour spent on a note filed under #技术 and #方法 is not half
     * an hour of each. Dividing it is arithmetic nobody asked for, so the hour
     * counts under both — and the surface says the rows do not add up.
     */
    const rows = timeByTag([
      { minutes: 60, tags: ['技术', '方法'] },
      { minutes: 30, tags: ['技术'] },
    ]);

    expect(rows).toEqual([
      { tag: '技术', minutes: 90, documents: 2 },
      { tag: '方法', minutes: 60, documents: 1 },
    ]);
  });

  it('keeps time that belongs to no tag, rather than hiding it', () => {
    // A report that dropped it would make every tag look bigger than it is.
    const rows = timeByTag([
      { minutes: 45, tags: [] },
      { minutes: 30, tags: ['读书'] },
    ]);

    expect(rows).toEqual([
      { tag: UNTAGGED, minutes: 45, documents: 1 },
      { tag: '读书', minutes: 30, documents: 1 },
    ]);
  });

  it('counts a repeated tag once, and ignores documents with no time', () => {
    const rows = timeByTag([
      // The same tag written twice on one entry is one tag (`ADR-0002`: the
      // file says it twice, the report is about the document).
      { minutes: 20, tags: ['复盘', '复盘'] },
      { minutes: 0, tags: ['技术'] },
    ]);

    expect(rows).toEqual([{ tag: '复盘', minutes: 20, documents: 1 }]);
  });

  it('is longest first, then alphabetical, and can be cut short', () => {
    const documents = [
      { minutes: 10, tags: ['乙'] },
      { minutes: 30, tags: ['甲'] },
      { minutes: 10, tags: ['丙'] },
    ];

    expect(timeByTag(documents).map((row) => row.tag)).toEqual(['甲', '丙', '乙']);
    expect(timeByTag(documents, { limit: 2 }).map((row) => row.tag)).toEqual(['甲', '丙']);
  });

});

/*
 * The tag report as a spreadsheet (`ADR-0210`). The interesting part is what the
 * file *does not* have: a total. The rows deliberately do not add up
 * (`ADR-0184`), so the rule lives in the column's own name, where a reader meets
 * it and a parser reads it as a string.
 */
describe('the tag report as CSV', () => {
  const rows = [
    { tag: '复盘', minutes: 45, documents: 1 },
    { tag: UNTAGGED, minutes: 120, documents: 3 },
  ];

  it('writes the rows the sidebar shows, in its order', () => {
    const csv = timeByTagCsv(rows);

    expect(csv).toContain('复盘,45,0:45,1');
    expect(csv).toContain('未打标签,120,2:00,3');
    expect(csv.indexOf('复盘,')).toBeLessThan(csv.indexOf('未打标签,'));
  });

  it('says the rule in the column’s name, not in a total row', () => {
    const csv = timeByTagCsv(rows);

    // The mark is part of the first line; the header follows it.
    expect(csv.split('\n')[0]?.slice(1)).toBe(
      '标签,分钟（一条记录带多个标签时，会算在每个标签下）,时长,文档数',
    );
    // No total: the one number a total row would carry is the one this report
    // cannot honestly put there.
    expect(csv).not.toContain('合计');
    expect(csv.trimEnd().split('\n')).toHaveLength(3);
  });

  it('starts with a byte-order mark, and writes a file for an empty period', () => {
    expect(timeByTagCsv(rows).charCodeAt(0)).toBe(0xfeff);
    // Nothing recorded is not a reason for a broken button: header, then end.
    expect(timeByTagCsv([])).toBe(
      '\uFEFF标签,分钟（一条记录带多个标签时，会算在每个标签下）,时长,文档数\n',
    );
  });
});
