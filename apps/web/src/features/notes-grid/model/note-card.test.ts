import { describe, expect, it } from 'vitest';
import type { Note } from '@orgdown/orgdown-core';
import { noteCardOf } from './note-card';

/**
 * Builds a note.
 * @param body - Body text.
 * @param title - Note title.
 * @returns The note.
 */
const noteOf = (body: string, title = 'Reading notes'): Note => ({
  slug: 'reading-notes',
  source: '',
  title,
  subtitle: null,
  body,
  bodySourceLines: [],
  status: null,
  audience: null,
  aliases: [],
  review: null,
  output: null,
  outputBy: null,
});

describe('noteCardOf', () => {
  it('takes the first image in the note as the cover', () => {
    const card = noteCardOf(
      noteOf(
        [
          '开场的一句话',
          '[[file:journal/attachments/diagram.png]]',
          '后面的说明',
          '[[file:journal/attachments/recording.m4a]]',
        ].join('\n'),
      ),
    );

    expect(card.cover).toBe('journal/attachments/diagram.png');
  });

  it('does not mistake a recording or a document for a cover', () => {
    expect(
      noteCardOf(noteOf('[[file:journal/attachments/voice.m4a]]')).cover,
    ).toBeNull();
    expect(
      noteCardOf(noteOf('[[file:journal/attachments/paper.pdf]]')).cover,
    ).toBeNull();
  });

  it('reads like writing, not like a file', () => {
    const card = noteCardOf(
      noteOf(
        [
          '* 这周的想法',
          '  见 [[orgdown://note/other][另一篇文稿]]，重点是 =间隔重复=。',
          '  - [ ] 一个待办',
          '    :PROPERTIES:',
        ].join('\n'),
      ),
    );

    // Markup, drawers and checkboxes are stripped; the words are kept.
    expect(card.excerpt).toBe('这周的想法 见 另一篇文稿，重点是 间隔重复。 一个待办');
  });

  it('leaves out the cover line itself, and code', () => {
    const card = noteCardOf(
      noteOf(
        [
          // The labelled spelling is what a paste or a drop writes.
          '[[file:journal/attachments/diagram.png][diagram.png]]',
          '#+begin_src js',
          'const x = 1;',
          '#+end_src',
          '结论在这里',
        ].join('\n'),
      ),
    );

    expect(card.cover).toBe('journal/attachments/diagram.png');
    expect(card.excerpt).toBe('结论在这里');
  });

  it('shows a table as cells and a timestamp as a spoken moment', () => {
    const card = noteCardOf(
      noteOf(
        [
          '| 键 | 作用 |',
          '|------+------|',
          '| C-c a | 日程 |',
          '',
          '会议 <2026-10-28 Wed 14:00-15:00> 缓存评审',
        ].join('\n'),
      ),
    );

    expect(card.excerpt).toBe(
      '键 · 作用 C-c a · 日程 会议 2026年10月28日 周三 14:00–15:00 缓存评审',
    );
  });

  it('cuts a long note at a sentence or a word, never mid-word', () => {
    const sentenced = noteCardOf(noteOf('第一句。第二句。'.repeat(30)));
    expect(sentenced.excerpt.endsWith('…')).toBe(true);
    // Ends on the sentence it could finish, not in the middle of one.
    expect(sentenced.excerpt.endsWith('。…')).toBe(true);
    expect(sentenced.excerpt.length).toBeLessThanOrEqual(142);

    const words = noteCardOf(noteOf('word '.repeat(60)));
    expect(words.excerpt.endsWith('…')).toBe(true);
    expect(words.excerpt).not.toMatch(/wor…$/);

    // A wall of text with nothing to break on stops at the limit.
    expect(noteCardOf(noteOf('前'.repeat(200))).excerpt).toBe(`${'前'.repeat(140)}…`);
  });

  it('keeps a short note as it is', () => {
    expect(noteCardOf(noteOf('短的一句话')).excerpt).toBe('短的一句话');
  });

  it('counts the characters a reader would count', () => {
    const card = noteCardOf(noteOf('一二三\n四五'));

    expect(card.length).toBe(5);
  });

  it('collects the tags, and stops before they take over the card', () => {
    const card = noteCardOf(noteOf('想法 #work #reading #idea #later'));

    expect(card.tags).toEqual(['work', 'reading', 'idea']);
  });

  it('keeps the title and slug it was given', () => {
    const card = noteCardOf(noteOf('x', 'My note'));

    expect(card.title).toBe('My note');
    expect(card.slug).toBe('reading-notes');
  });

  it('carries how far along the document is, including saying nothing', () => {
    expect(noteCardOf({ ...noteOf('x'), status: 'draft' }).status).toBe('draft');
    // A note that declares nothing is not a draft (`ADR-0027`), and the card
    // shows no chip for it.
    expect(noteCardOf(noteOf('x')).status).toBeNull();
  });
});
