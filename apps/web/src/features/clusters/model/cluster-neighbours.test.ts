import { describe, expect, it } from 'vitest';
import { documentHref, neighboursOf, takable } from './cluster-neighbours';

const found = [
  { kind: 'note' as const, id: '乙', label: '乙', day: '', context: '见 [[乙]]。' },
  { kind: 'journal' as const, id: 'e1', label: '那条记录', day: '2026-09-07', context: '' },
];

describe('documentHref', () => {
  it('opens a note on its page and an entry on the timeline', () => {
    expect(documentHref('note', '间隔重复')).toBe(`/notes/${encodeURIComponent('间隔重复')}`);
    expect(documentHref('journal', 'e1')).toBe('/?entry=e1');
  });
});

describe('neighboursOf', () => {
  it('keeps a document that is already on the canvas, and says so', () => {
    /*
     * Hiding it would look like a link that went nowhere; saying "已经在工作台上"
     * is the honest row (`ADR-0133`).
     */
    const rows = neighboursOf(found, new Set(['note:乙']));

    expect(rows.map((row) => row.candidate.key)).toEqual(['note:乙', 'journal:e1']);
    expect(rows.map((row) => row.onCanvas)).toEqual([true, false]);
    /*
     * Every row carries the `orgdown://` reference it points at, so the window's
     * one hover-preview layer finds it (`ADR-0056`) — a list in this application
     * does not get a preview of its own (`ADR-0138`).
     */
    expect(rows.map((row) => row.reference)).toEqual(['orgdown://note/乙', 'orgdown://journal/e1']);
    // The sentence the link is in travels with the row (`ADR-0061`).
    expect(rows[0]?.context).toBe('见 [[乙]]。');
    expect(rows[1]?.href).toBe('/?entry=e1');
  });
});

describe('takable', () => {
  it('offers what the take would write: the ones that are not on the canvas', () => {
    expect(takable(neighboursOf(found, new Set(['note:乙']))).map((one) => one.key)).toEqual([
      'journal:e1',
    ]);
  });
});
