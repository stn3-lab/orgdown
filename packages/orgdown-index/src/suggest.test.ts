import { describe, expect, it } from 'vitest';
import { suggestQuery } from './suggest.ts';

const context = {
  tags: ['读书', '读书/技术', '复盘', 'work'],
  today: '2026-09-15',
};

/** Suggests for a query with the caret at its end. */
const at = (query: string) => suggestQuery(query, query.length, context);

describe('suggestQuery', () => {
  it('names the fields while one is being typed', () => {
    expect(at('ta').map((suggestion) => suggestion.insert)).toEqual(['tag:']);
    // In the order the engine declares its fields, which is the order the
    // documentation lists them in.
    expect(at('p').map((suggestion) => suggestion.insert)).toEqual(['prop:', 'path:']);
  });

  it('offers the workspace’s names for a cluster too', () => {
    /*
     * A cluster **is** one of the names the workspace uses (`ADR-0126`), so the
     * field offers the same vocabulary the tag field does — a field whose values
     * can only be learned from a document is a field nobody fills in.
     */
    expect(at('cluster:读').map((suggestion) => suggestion.insert)).toEqual([
      'cluster:读书',
      'cluster:读书/技术',
    ]);
  });

  it('leaves an empty box to the tag vocabulary it already shows', () => {
    expect(at('')).toEqual([]);
  });

  it('offers the values a field accepts', () => {
    expect(at('todo:').map((suggestion) => suggestion.insert)).toEqual([
      'todo:open',
      'todo:done',
      'todo:none',
    ]);
    expect(at('has:').map((suggestion) => suggestion.label)).toContain('has:dangling');
  });

  it('narrows the values to what was typed', () => {
    expect(at('due:o').map((suggestion) => suggestion.insert)).toEqual(['due:overdue']);
    expect(at('in:no').map((suggestion) => suggestion.insert)).toEqual(['in:note']);
  });

  it('offers the workspace’s own tags, wherever the text matches', () => {
    // Someone who remembers 技术 should find 读书/技术, and the vocabulary
    // order (most used first) decides what is offered first.
    expect(at('tag:技术').map((suggestion) => suggestion.insert)).toEqual(['tag:读书/技术']);
    expect(at('tag:读').map((suggestion) => suggestion.insert)).toEqual([
      'tag:读书',
      'tag:读书/技术',
    ]);
  });

  it('keeps a negation a negation', () => {
    expect(at('-tag:读').map((suggestion) => suggestion.insert)).toEqual([
      '-tag:读书',
      '-tag:读书/技术',
    ]);
    expect(at('-ta').map((suggestion) => suggestion.insert)).toEqual(['-tag:']);
  });

  it('offers today for the two date fields', () => {
    expect(at('after:').map((suggestion) => suggestion.insert)).toEqual(['after:2026-09-15']);
    expect(at('before:').map((suggestion) => suggestion.insert)).toEqual(['before:2026-09-15']);
  });

  it('suggests nothing for a field the engine does not know', () => {
    // A typo stays a word to search for, which is the engine's own rule.
    expect(at('titel:')).toEqual([]);
  });

  it('reads the token the caret is in, not the whole box', () => {
    const input = '会议 tag:读';
    // The caret is inside the tag value, which is the token being typed.
    expect(suggestQuery(input, 9, context).map((suggestion) => suggestion.insert)).toEqual([
      'tag:读书',
      'tag:读书/技术',
    ]);
    // With the caret in the first word, the field list is offered instead.
    expect(suggestQuery('ta 会议', 2, context).map((suggestion) => suggestion.insert)).toEqual([
      'tag:',
    ]);
  });

  it('stops at a handful', () => {
    const many = { tags: Array.from({ length: 40 }, (_, index) => `t${index}`), today: '2026-09-15' };
    expect(suggestQuery('tag:t', 5, many)).toHaveLength(8);
  });
});
