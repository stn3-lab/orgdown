import { describe, expect, it } from 'vitest';
import { parseOrgDocument } from './document.ts';

const WEEKLY_FILE = [
  '#+TITLE: Journal',
  '',
  '* 2026-09-07 Monday',
  '** 09:15 Buy oat milk',
  '   :PROPERTIES:',
  '   :ID: entry-a',
  '   :CREATED: 2026-09-07T01:15:00.000Z',
  '   :UPDATED: 2026-09-07T01:15:00.000Z',
  '   :END:',
  '   - two litres',
  '** 21:40 Read about spaced repetition',
  '   :PROPERTIES:',
  '   :ID: entry-b',
  '   :CREATED: 2026-09-07T13:40:00.000Z',
  '   :UPDATED: 2026-09-07T13:40:00.000Z',
  '   :END:',
  '',
].join('\n');

/**
 * Reads a source line by index, for assertion readability.
 * @param index - Zero-based line index.
 * @returns The line at that index.
 */
const lineAt = (index: number): string => WEEKLY_FILE.split('\n')[index];

describe('parseOrgDocument', () => {
  it('captures the preamble before the first headline', () => {
    const document = parseOrgDocument(WEEKLY_FILE);

    expect(document.preamble).toEqual(['#+TITLE: Journal']);
  });

  it('records headline levels and titles in document order', () => {
    const document = parseOrgDocument(WEEKLY_FILE);

    expect(document.headings.map((heading) => [heading.level, heading.title])).toEqual([
      [1, '2026-09-07 Monday'],
      [2, '09:15 Buy oat milk'],
      [2, '21:40 Read about spaced repetition'],
    ]);
  });

  it('reads a property drawer and where its content begins', () => {
    const [, firstEntry] = parseOrgDocument(WEEKLY_FILE).headings;

    expect(firstEntry.hasPropertyDrawer).toBe(true);
    expect(firstEntry.properties.get('ID')).toBe('entry-a');
    expect(lineAt(firstEntry.contentStart)).toBe('   - two litres');
  });

  it('ends a heading body at the next headline of any level', () => {
    const [, firstEntry] = parseOrgDocument(WEEKLY_FILE).headings;

    // The drawer and the single list line, but not the following entry.
    expect(lineAt(firstEntry.bodyEnd)).toBe('** 21:40 Read about spaced repetition');
  });

  it('extends a date heading over its whole subtree', () => {
    const [dateHeading] = parseOrgDocument(WEEKLY_FILE).headings;

    expect(dateHeading.bodyEnd).toBe(dateHeading.bodyStart);
    // The date heading owns both entries, so its subtree runs to the end.
    expect(dateHeading.subtreeEnd).toBe(WEEKLY_FILE.split('\n').length - 1);
  });

  it('treats an indented asterisk as body text, not a headline', () => {
    const text = ['* Real heading', '   * not a heading', ''].join('\n');
    const document = parseOrgDocument(text);

    expect(document.headings).toHaveLength(1);
    expect(document.headings[0].level).toBe(1);
  });

  it('reports an unterminated drawer as absent', () => {
    const text = ['* Half written', '  :PROPERTIES:', '  :ID: broken', ''].join('\n');
    const [heading] = parseOrgDocument(text).headings;

    expect(heading.hasPropertyDrawer).toBe(false);
    expect(heading.properties.size).toBe(0);
  });

  it('finds the drawer when a planning line comes first', () => {
    /*
     * Org's own order under a headline is headline, planning line, drawer. A
     * reader that only looked at the line directly after the headline would call
     * this heading propertyless — which is exactly how an entry Emacs had dated
     * became invisible to this application.
     */
    const text = [
      '* TODO Write the report',
      '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>',
      '  :PROPERTIES:',
      '  :ID: report',
      '  :END:',
      '  some prose',
    ].join('\n');
    const [heading] = parseOrgDocument(text).headings;

    expect(heading.hasPropertyDrawer).toBe(true);
    expect(heading.properties.get('ID')).toBe('report');
    // The content starts after the drawer, so the date is not read as content.
    expect(heading.contentStart).toBe(5);
  });

  it('handles an empty document', () => {
    const document = parseOrgDocument('');

    expect(document.headings).toEqual([]);
    expect(document.preamble).toEqual([]);
  });
});
