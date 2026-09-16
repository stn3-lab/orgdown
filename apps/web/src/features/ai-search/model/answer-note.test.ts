import { describe, expect, it } from 'vitest';
import { answerNoteOf, answerSectionOf } from './answer-note';
import type { WorkspaceAnswer } from '../hooks/use-workspace-answer';

/** An answer with the given sources. */
const answer = (sources: WorkspaceAnswer['sources']): WorkspaceAnswer => ({
  title: '问：排期是什么时候定的？',
  noteTitle: '排期是什么时候定的？',
  question: '排期是什么时候定的？',
  text: '排期是周一和产品确认的 [1]。',
  sources,
});

describe('answerNoteOf', () => {
  it('keeps the answer and names where it came from', () => {
    const note = answerNoteOf([
      answer([
        {
          reference: 'orgdown://journal/abc',
          label: '和产品确认了排期',
          day: '2026-09-14',
          text: '正文',
        },
      ]),
    ]);

    expect(note.title).toBe('排期是什么时候定的？');
    expect(note.body).toContain('排期是周一和产品确认的 [1]。');
    expect(note.body).toContain('来源：');
    // A reference, not a copy: the new note joins the link graph.
    expect(note.body).toContain('- [[orgdown://journal/abc][和产品确认了排期 · 2026-09-14]]');
  });

  it('lists a source that has no reference as plain text', () => {
    const note = answerNoteOf([answer([{ label: '一段摘录', day: '', text: '正文' }])]);

    expect(note.body).toContain('- 一段摘录');
    expect(note.body).not.toContain('[[]]');
  });

  it('writes no sources section when there was nothing to read', () => {
    // An answer the agent gave from its own knowledge has no material behind
    // it, and a dangling 「来源：」 heading would promise what nobody can find.
    const note = answerNoteOf([answer([])]);

    expect(note.body).toBe('排期是周一和产品确认的 [1]。');
    expect(note.body).not.toContain('来源：');
  });

  it('turns a review into a note named after its range', () => {
    const note = answerNoteOf([{
      title: '回顾：本周',
      noteTitle: '本周回顾',
      question: '本周',
      text: '做了什么\n- 一件事',
      sources: [],
    }]);

    expect(note.title).toBe('本周回顾');
    expect(note.body).toContain('做了什么');
  });

  it('flattens and caps a title, so a pasted question stays a file name', () => {
    const long = answerNoteOf([{
      title: '问：x',
      noteTitle: `第一行\n${'很长'.repeat(60)}`,
      question: 'x',
      text: '回答',
      sources: [],
    }]);

    expect(long.title).not.toContain('\n');
    expect(long.title.length).toBeLessThanOrEqual(60);
    expect(long.title.endsWith('…')).toBe(true);
  });

  it('keeps a conversation as a conversation', () => {
    const note = answerNoteOf([
      answer([{ reference: 'orgdown://note/reading', label: 'Reading notes', day: '', text: '正文' }]),
      {
        title: '追问：那第二点呢？',
        noteTitle: '那第二点呢？',
        question: '那第二点呢？',
        text: '第二点是分批上线 [1]。',
        sources: [{ reference: 'orgdown://note/reading', label: 'Reading notes', day: '', text: '正文' }],
      },
    ]);

    // A follow-up without the answer it followed is not rereadable, so both
    // turns are written, each with the sources its citations point at.
    expect(note.title).toBe('排期是什么时候定的？');
    expect(note.body).toContain('* 排期是什么时候定的？');
    expect(note.body).toContain('* 那第二点呢？');
    expect(note.body).toContain('第二点是分批上线 [1]。');
    expect(note.body.match(/来源：/g)).toHaveLength(2);
  });
});

describe('answerSectionOf', () => {
  it('writes the answer as a heading, so it joins the note like any section', () => {
    const section = answerSectionOf([
      answer([{ reference: 'orgdown://note/reading', label: 'Reading notes', day: '', text: '正文' }]),
    ]);

    expect(section.startsWith('* 排期是什么时候定的？\n\n')).toBe(true);
    expect(section).toContain('排期是周一和产品确认的 [1]。');
    expect(section).toContain('- [[orgdown://note/reading][Reading notes]]');
  });

  it('has nothing to append when there is no exchange', () => {
    expect(answerSectionOf([])).toBe('');
  });
});
