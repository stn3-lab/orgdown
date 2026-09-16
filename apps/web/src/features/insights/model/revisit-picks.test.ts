import { describe, expect, it } from 'vitest';
import { MAX_REVISIT_PICKS } from '@/ai/prompts/revisit-prompt';
import { parseRevisitPicks } from './revisit-picks';

const KNOWN = ['journal:abc', 'note:reading', 'journal:def'];

describe('parseRevisitPicks', () => {
  it('keeps what was sent, in the order the agent named it', () => {
    const answer = JSON.stringify({
      picks: [
        { id: 'note:reading', why: '这是那个想法的第一版' },
        { id: 'journal:abc', why: '今天要用的材料在这里' },
      ],
    });

    expect(parseRevisitPicks(answer, KNOWN)).toEqual([
      { id: 'note:reading', why: '这是那个想法的第一版' },
      { id: 'journal:abc', why: '今天要用的材料在这里' },
    ]);
  });

  it('drops anything the program did not send', () => {
    // A card pointing at a document nobody can open is worse than no card: this
    // is the rule that keeps a model's invented id off the page.
    const answer = JSON.stringify({
      picks: [
        { id: 'note:invented', why: '编的' },
        { id: 'journal:def', why: '真的' },
      ],
    });

    expect(parseRevisitPicks(answer, KNOWN)).toEqual([{ id: 'journal:def', why: '真的' }]);
  });

  it('reads a fenced answer, and one wrapped in prose', () => {
    const fenced = [
      '看了一遍：',
      '```json',
      '{"picks":[{"id":"journal:abc","why":"值得回头"}]}',
      '```',
    ].join('\n');

    expect(parseRevisitPicks(fenced, KNOWN)).toEqual([
      { id: 'journal:abc', why: '值得回头' },
    ]);
  });

  it('picks nothing out of prose, or out of the wrong shape', () => {
    expect(parseRevisitPicks('这些都不值得看。', KNOWN)).toEqual([]);
    expect(parseRevisitPicks('{"picks":[]}', KNOWN)).toEqual([]);
    expect(parseRevisitPicks('{"picks":"nope"}', KNOWN)).toEqual([]);
    expect(parseRevisitPicks('', KNOWN)).toEqual([]);
  });

  it('keeps one of each, and no more than the cap', () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: `journal:new-${index}`,
      why: `理由 ${index}`,
    }));
    const answer = JSON.stringify({
      picks: [{ id: 'journal:abc', why: '第一次' }, { id: 'journal:abc', why: '又一次' }, ...many],
    });

    const kept = parseRevisitPicks(answer, [...KNOWN, ...many.map((one) => one.id)]);

    expect(kept[0]).toEqual({ id: 'journal:abc', why: '第一次' });
    expect(kept).toHaveLength(MAX_REVISIT_PICKS);
    expect(new Set(kept.map((one) => one.id)).size).toBe(kept.length);
  });

  it('keeps a missing reason as an empty one rather than dropping the pick', () => {
    // The choice is the part that has to be usable; the sentence is what the
    // card can say less about.
    const answer = JSON.stringify({ picks: [{ id: 'journal:abc' }] });

    expect(parseRevisitPicks(answer, KNOWN)).toEqual([{ id: 'journal:abc', why: '' }]);
  });

  it('keeps as many as the reader asked for, and no more', () => {
    /*
     * The number in the request and the number of rows kept from the answer are
     * the same number (`F-IA-005` AC32): a request that says one and an
     * interface that shows five would be the difference nobody notices until
     * they read the bill.
     */
    const answer = JSON.stringify({
      picks: [
        { id: 'journal:abc', why: '第一次' },
        { id: 'note:另一篇', why: '第二次' },
      ],
    });

    expect(parseRevisitPicks(answer, [...KNOWN, 'note:另一篇'], 1)).toEqual([
      { id: 'journal:abc', why: '第一次' },
    ]);
  });
});
