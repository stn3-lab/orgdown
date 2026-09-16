import { describe, expect, it } from 'vitest';
import { consolidatedNoteOf } from './consolidate-note';

const sources = [
  { reference: 'orgdown://journal/entry-1', label: '2026-09-07 09:15' },
  { reference: 'orgdown://journal/entry-2', label: '2026-09-08 21:40' },
];

/** An answer with a document in a fenced block, the way the prompt asks. */
const answerWith = (document: string): string => `这是整理后的版本。\n\`\`\`org\n${document}\n\`\`\``;

describe('consolidatedNoteOf', () => {
  it('lifts the title out of the document the agent wrote', () => {
    const note = consolidatedNoteOf(
      answerWith('#+TITLE: 间隔重复的用法\n\n* 为什么有效\n  忘记不是失败。'),
      sources,
    );

    expect(note?.title).toBe('间隔重复的用法');
    // The title is not repeated as the body's first line.
    expect(note?.body).toContain('* 为什么有效');
    expect(note?.body).not.toContain('#+TITLE');
  });

  it('accepts a heading as the title when there is no keyword', () => {
    const note = consolidatedNoteOf(answerWith('* 间隔重复\n\n正文'), sources);

    expect(note?.title).toBe('间隔重复');
    expect(note?.body).toContain('正文');
  });

  it('falls back to the first line, and keeps the rest', () => {
    const note = consolidatedNoteOf(answerWith('间隔重复\n\n正文'), sources);

    expect(note?.title).toBe('间隔重复');
    expect(note?.body).toContain('正文');
  });

  it('writes where the note came from, from the entries that were sent', () => {
    /*
     * The application writes the sources, not the agent: a note cannot cite
     * something it was not given, and an invented id would be a dangling link
     * in somebody's graph.
     */
    const note = consolidatedNoteOf(answerWith('#+TITLE: 标题\n\n正文'), sources);

    expect(note?.body).toContain('来源：');
    expect(note?.body).toContain('- [[orgdown://journal/entry-1][2026-09-07 09:15]]');
    expect(note?.body).toContain('- [[orgdown://journal/entry-2][2026-09-08 21:40]]');
  });

  it('marks a source that cannot be linked as plain text', () => {
    const note = consolidatedNoteOf(answerWith('#+TITLE: 标题\n\n正文'), [
      { reference: null, label: '一条没有编号的记录' },
    ]);

    expect(note?.body).toContain('- 一条没有编号的记录');
  });

  it('caps a title that would be a paragraph', () => {
    const long = '很长的一个标题'.repeat(20);
    const note = consolidatedNoteOf(answerWith(`#+TITLE: ${long}\n\n正文`), sources);

    expect(note?.title.length).toBe(60);
    expect(note?.title.endsWith('…')).toBe(true);
  });

  it('has nothing to make a note out of when the agent proposed none', () => {
    // An answer that only explains has no document in it.
    expect(consolidatedNoteOf('这几条讲的是同一件事，建议合成一篇。', sources)).toBeNull();
    expect(consolidatedNoteOf(answerWith('   \n'), sources)).toBeNull();
  });
});
