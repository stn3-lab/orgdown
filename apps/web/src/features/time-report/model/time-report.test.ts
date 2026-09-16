import { describe, expect, it } from 'vitest';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import { timeReport, timeReportCsv } from './time-report';

/** One document's text, with everything else about it left out. */
const doc = (key: string, text: string): DocumentMaterial =>
  ({
    kind: key.startsWith('note:') ? 'note' : 'entry',
    id: key,
    key,
    title: key,
    snippet: '',
    day: '',
    tags: [],
    text,
    references: [],
    backlinks: 0,
    characters: 0,
  }) as unknown as DocumentMaterial;

const clocked = (title: string, from: string, to: string): string =>
  [`* TODO ${title}`, `  CLOCK: [${from}]--[${to}]`].join('\n');

describe('timeReport', () => {
  const material = [
    doc('journal:1', clocked('写周报', '2026-09-14 Mon 09:30', '2026-09-14 Mon 10:45')),
    doc('journal:2', clocked('写周报', '2026-09-15 Tue 09:00', '2026-09-15 Tue 09:30')),
    doc('note:reading', clocked('读书', '2026-09-15 Tue 20:00', '2026-09-15 Tue 21:00')),
    // Outside the period, and therefore not in it.
    doc('journal:0', clocked('写周报', '2026-08-01 Sat 09:00', '2026-08-01 Sat 10:00')),
  ];

  const report = timeReport(material, { today: '2026-09-15', days: 7 });

  it('adds up the same task across documents, because that is what was asked', () => {
    // 写周报 was clocked in two entries; the question is how long it took.
    expect(report.entries.find((entry) => entry.title === '写周报')).toEqual({
      title: '写周报',
      minutes: 105,
      documents: 2,
    });
  });

  it('lists the tasks with the most time first', () => {
    expect(report.entries.map((entry) => entry.title)).toEqual(['写周报', '读书']);
    expect(report.total).toBe(165);
  });

  it('leaves out what was clocked before the period', () => {
    // 8 月 1 日 is outside the seven days ending on the 15th.
    expect(report.entries.some((entry) => entry.minutes === 60 && entry.documents > 1)).toBe(false);
  });

  it('says how many days it covers, so the card can say it too', () => {
    expect(report.days).toBe(7);
  });

  it('counts a document once per task, however many clocks it holds', () => {
    const twice = [
      doc(
        'journal:1',
        [
          '* TODO 写周报',
          '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:30]',
          '  CLOCK: [2026-09-14 Mon 10:00]--[2026-09-14 Mon 10:15]',
        ].join('\n'),
      ),
    ];

    expect(timeReport(twice, { today: '2026-09-15', days: 7 }).entries[0]).toEqual({
      title: '写周报',
      minutes: 45,
      documents: 1,
    });
  });

  it('has nothing to say when nothing was clocked', () => {
    const empty = timeReport([doc('note:a', '#+TITLE: 甲\n\n正文。')], {
      today: '2026-09-15',
      days: 7,
    });

    expect(empty.entries).toEqual([]);
    expect(empty.total).toBe(0);
  });

  it('counts a running clock up to now, so a task in progress is visible', () => {
    const report = timeReport([doc('journal:1', clocked('正在做的事', '2026-09-15 Tue 09:00', '2026-09-15 Tue 09:42'))], {
      today: '2026-09-15',
      days: 7,
      now: new Date(2026, 8, 15, 9, 42),
    });

    expect(report.entries[0]?.minutes).toBe(42);
  });

});

/*
 * The report as a spreadsheet (`ADR-0209`): one row per task, the sum, and the
 * two things a CSV needs — escaping and a byte-order mark.
 */
describe('the time report as CSV', () => {
  const report = {
    entries: [
      { title: '写完《x, y》这一节', minutes: 95, documents: 2 },
      { title: '读 "稿"', minutes: 12, documents: 1 },
    ],
    total: 107,
    days: 7,
  };

  it('writes the card’s own rows, with a header and the sum', () => {
    const csv = timeReportCsv(report);

    expect(csv).toContain('任务,分钟,时长');
    // The title has a comma in it, so the cell is quoted — which is the point.
    expect(csv).toContain('"写完《x, y》这一节",95,1:35');
    expect(csv).toContain('合计,107,1:47');
    // The report's own order, which is "most time first" — not re-sorted here.
    expect(csv.indexOf('1:35')).toBeLessThan(csv.indexOf('读'));
  });

  it('quotes a cell that would otherwise break the file', () => {
    // A task is a sentence somebody wrote: commas and quotes are what sentences
    // have, and a `join(',')` would move a column.
    const csv = timeReportCsv({ entries: [{ title: 'a "b", c', minutes: 5, documents: 1 }], total: 5, days: 1 });

    expect(csv).toContain('"a ""b"", c",5,0:05');
  });

  it('starts with a byte-order mark, or Excel reads Chinese as mojibake', () => {
    expect(timeReportCsv(report).charCodeAt(0)).toBe(0xfeff);
  });

  it('is a file, whatever the report holds', () => {
    // An empty period still exports: a spreadsheet with a header and a zero is
    // an answer, and a button that produced nothing would look broken.
    const csv = timeReportCsv({ entries: [], total: 0, days: 7 });

    expect(csv).toBe('\uFEFF任务,分钟,时长\n合计,0,0:00\n');
  });
});
