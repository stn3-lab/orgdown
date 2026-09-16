import { describe, expect, it } from 'vitest';
import { MAX_SNIPPET_LENGTH, searchDocuments, type SearchableDocument } from './search.ts';

/** Builds a document fixture. */
const doc = (id: string, title: string, text: string): SearchableDocument => ({
  id,
  title,
  text,
});

describe('searchDocuments', () => {
  it('matches the title and says so without inventing a snippet', () => {
    const matches = searchDocuments([doc('a', 'Reading notes', 'body')], 'reading');

    expect(matches).toEqual([{ id: 'a', title: 'Reading notes', snippet: '' }]);
  });

  it('returns the line that matched, so the result explains itself', () => {
    const matches = searchDocuments(
      [doc('a', 'Reading notes', 'first line\nspaced repetition works\nlast line')],
      'repetition',
    );

    expect(matches).toEqual([
      { id: 'a', title: 'Reading notes', snippet: 'spaced repetition works' },
    ]);
  });

  it('keeps the match visible in a long line', () => {
    const padding = 'x'.repeat(200);
    const matches = searchDocuments([doc('a', 't', `${padding} needle ${padding}`)], 'needle');

    // A snippet cut from the start of the line would hide the reason the result
    // is in the list at all.
    expect(matches[0].snippet).toContain('needle');
    expect(matches[0].snippet.length).toBeLessThanOrEqual(MAX_SNIPPET_LENGTH + 2);
    expect(matches[0].snippet.startsWith('…')).toBe(true);
  });

  it('finds text written differently from the way it was typed', () => {
    /*
     * `ADR-0171`: a scan that fails for a reason the reader cannot see is a scan
     * that lies about the workspace. An IME puts a space where the document has
     * none, and `：` and `:` are two keys that look alike — for notes written in
     * Chinese these are ordinary days, not edge cases.
     */
    const document = doc('a', '间隔重复', '三个尺度：一天、一周、一个月');

    expect(searchDocuments([document], '间隔 重复')).toHaveLength(1);
    expect(searchDocuments([document], '间隔重复')).toHaveLength(1);
    // Full-width punctuation, half-width query.
    expect(searchDocuments([document], '尺度:一天')).toHaveLength(1);
    expect(searchDocuments([document], '尺度：一天')).toHaveLength(1);
    // Full-width Latin too, which NFKC maps onto its ordinary form.
    expect(searchDocuments([doc('b', 'GPT notes', 'body')], 'ＧＰＴ')).toHaveLength(1);
  });

  it('shows the line as it was written, not as it was matched', () => {
    const matches = searchDocuments(
      [doc('a', 't', '前言\n三个时间尺度：一天\n后记')],
      '尺度: 一天',
    );

    // The snippet is the document's own line: the folded form is a comparison,
    // never something a reader is shown.
    expect(matches[0]?.snippet).toBe('三个时间尺度：一天');
  });

  it('finds a phrase written across a line break', () => {
    // A wrapped line is not a different document: the fold removes the newline
    // the same way it removes the space, and the snippet is the line it starts on.
    const matches = searchDocuments([doc('a', 't', '间隔\n重复很好用')], '间隔 重复');

    expect(matches).toHaveLength(1);
    expect(matches[0]?.snippet).toBe('间隔');
  });

  it('ignores case, because a query is typed, not copied', () => {
    expect(searchDocuments([doc('a', 'T', 'Mixed Case')], 'mixed case')).toHaveLength(1);
  });

  it('answers nothing for an empty or whitespace query', () => {
    expect(searchDocuments([doc('a', 'T', 'body')], '   ')).toEqual([]);
  });

  it('stops at the limit', () => {
    const documents = Array.from({ length: 10 }, (_, index) => doc(`d${index}`, 'T', 'body'));

    expect(searchDocuments(documents, 'body', 3)).toHaveLength(3);
  });

  it('reports every match once, even when a document mentions it twice', () => {
    const matches = searchDocuments([doc('a', 'T', 'tag\ntag')], 'tag');

    expect(matches).toHaveLength(1);
  });
});
