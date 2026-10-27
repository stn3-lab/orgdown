import { describe, expect, it } from 'vitest';
import { parseRelatedSuggestions } from './related-suggestions';

const KNOWN = ['journal:abc', 'note:reading', 'journal:def'];

describe('parseRelatedSuggestions', () => {
  it('keeps what was sent, in the order the agent named it', () => {
    const answer = JSON.stringify({
      related: [
        { id: 'note:reading', why: '同一本书的文稿' },
        { id: 'journal:abc', why: '那条记录补上了缺的一半' },
      ],
    });

    expect(parseRelatedSuggestions(answer, KNOWN)).toEqual([
      { id: 'note:reading', why: '同一本书的文稿' },
      { id: 'journal:abc', why: '那条记录补上了缺的一半' },
    ]);
  });

  it('drops anything the program did not send', () => {
    // A document the user cannot open is worse than no suggestion: this is the
    // rule that keeps a model's invented reference out of the graph.
    const answer = JSON.stringify({
      related: [
        { id: 'note:invented', why: '编的' },
        { id: 'journal:abc', why: '真的' },
      ],
    });

    expect(parseRelatedSuggestions(answer, KNOWN)).toEqual([
      { id: 'journal:abc', why: '真的' },
    ]);
  });

  it('reads a fenced answer, and one wrapped in prose', () => {
    const fenced = ['我看了一下：', '```json', '{"related":[{"id":"journal:def","why":"同一个话题"}]}', '```'].join(
      '\n',
    );

    expect(parseRelatedSuggestions(fenced, KNOWN)).toEqual([
      { id: 'journal:def', why: '同一个话题' },
    ]);
  });

  it('proposes nothing when the agent answered in prose', () => {
    expect(parseRelatedSuggestions('没找到相关的。', KNOWN)).toEqual([]);
    expect(parseRelatedSuggestions('{"related":[]}', KNOWN)).toEqual([]);
    expect(parseRelatedSuggestions('{"related":"nope"}', KNOWN)).toEqual([]);
    expect(parseRelatedSuggestions('', KNOWN)).toEqual([]);
  });

  it('keeps one of each, and no more than the cap', () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: index === 1 ? 'journal:abc' : `journal:new-${index}`,
      why: `理由 ${index}`,
    }));
    const answer = JSON.stringify({ related: [{ id: 'journal:abc', why: '第一次' }, ...many] });

    const kept = parseRelatedSuggestions(answer, [...KNOWN, ...many.map((one) => one.id)]);

    expect(kept.length).toBeLessThanOrEqual(5);
    expect(kept.filter((one) => one.id === 'journal:abc')).toHaveLength(1);
  });

  it('keeps a missing reason as an empty line rather than dropping the document', () => {
    const answer = JSON.stringify({ related: [{ id: 'journal:abc' }] });

    expect(parseRelatedSuggestions(answer, KNOWN)).toEqual([{ id: 'journal:abc', why: '' }]);
  });
});
