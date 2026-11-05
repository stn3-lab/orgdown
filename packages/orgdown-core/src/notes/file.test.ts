import { describe, expect, it } from 'vitest';
import {
  parseNoteFile,
  readNoteAliases,
  readNoteAudience,
  readNoteOutput,
  readNoteOutputBy,
  readNoteReview,
  readNoteStatus,
  replaceNoteBody,
  rescheduleNoteTask,
  serializeNote,
  setNoteAliases,
  setNoteAudience,
  setNoteOutput,
  setNoteOutputBy,
  setNoteStatus,
  setNoteTaskState,
  setNoteTitle,
  toggleNoteCheckboxOnLine,
} from './file.ts';

describe('serializeNote', () => {
  it('writes a title keyword and the body', () => {
    expect(serializeNote({ title: 'Reading', body: 'first line\nsecond' })).toBe(
      '#+TITLE: Reading\n\nfirst line\nsecond\n',
    );
  });

  it('handles a note without a body', () => {
    expect(serializeNote({ title: 'Empty', body: '  ' })).toBe('#+TITLE: Empty\n');
  });
});

describe('parseNoteFile', () => {
  it('reads the title and body back', () => {
    const text = serializeNote({ title: 'Reading', body: 'Some notes.' });

    expect(parseNoteFile('notes/reading.org', text)).toEqual({
      slug: 'reading',
      source: text,
      title: 'Reading',
      subtitle: null,
      body: 'Some notes.',
      bodySourceLines: [2],
      status: null,
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
  });

  it('falls back to the slug when the file has no title', () => {
    expect(parseNoteFile('notes/ideas.org', 'just a thought')).toEqual({
      slug: 'ideas',
      source: 'just a thought',
      title: 'ideas',
      subtitle: null,
      body: 'just a thought',
      bodySourceLines: [0],
      status: null,
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
  });

  it('keeps a keyword before the title in the file header', () => {
    const note = parseNoteFile('notes/a.org', '#+AUTHOR: me\n#+TITLE: Real title\n\nbody');

    expect(note?.title).toBe('Real title');
    expect(note?.body).toBe('body');
  });

  it('keeps text above the title and below its header', () => {
    const note = parseNoteFile(
      'notes/mid-title.org',
      [
        'Opening paragraph.',
        '',
        '#+TITLE: Real title',
        '#+SUBTITLE: A subtitle',
        '',
        'Later paragraph.',
      ].join('\n'),
    );

    expect(note?.title).toBe('Real title');
    expect(note?.subtitle).toBe('A subtitle');
    expect(note?.body).toBe('Opening paragraph.\n\nLater paragraph.');
  });

  it('reads a title below setup comments and a property drawer', () => {
    const text = [
      '# setup for export',
      ':PROPERTIES:',
      ':ID: 0B63B7E1-535B-4C26-AD81-003CC7183E16',
      ':END:',
      '#+STARTUP: overview',
      '',
      '#+TITLE: The real title',
      '#+SUBTITLE: From the file header',
      '#+AUTHOR: San',
      '',
      'body',
    ].join('\n');

    const note = parseNoteFile('notes/setup.org', text);

    expect(note?.title).toBe('The real title');
    expect(note?.subtitle).toBe('From the file header');
    expect(note?.body).toBe('body');
    expect(note?.bodySourceLines).toEqual([10]);
  });

  it('does not read a title keyword from the document body', () => {
    const note = parseNoteFile(
      'notes/body-title.org',
      '* A headline\n#+TITLE: Not the document title\n',
    );

    expect(note?.title).toBe('body-title');
  });

  it('returns null for a path that is not a note', () => {
    expect(parseNoteFile('journal/2026/2026-09-07.org', '#+TITLE: x')).toBeNull();
  });

  it('round-trips through serialize and parse', () => {
    const note = { title: 'Round trip', body: '- a\n- b\n\nsecond paragraph' };

    expect(parseNoteFile('notes/round-trip.org', serializeNote(note))).toEqual({
      slug: 'round-trip',
      source: serializeNote(note),
      ...note,
      bodySourceLines: [2, 3, 4, 5],
      subtitle: null,
      status: null,
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
  });

  it('reads how far along a document is, and who it is for', () => {
    const text = ['#+TITLE: 上周的复盘', '#+STATUS: shaping', '#+AUDIENCE: 团队', '', 'body'].join(
      '\n',
    );
    const note = parseNoteFile('notes/review.org', text);

    expect(note?.status).toBe('shaping');
    expect(note?.audience).toBe('团队');
    // The keywords are the header; the body still starts where it did.
    expect(note?.body).toBe('body');
  });

  it('treats a status it does not know as unstated', () => {
    // A hand-written word is not a state we can render, and guessing one would
    // be a claim about the user's document (`ADR-0027`).
    expect(readNoteStatus('#+TITLE: T\n#+STATUS: 大概写完了\n')).toBeNull();
    expect(readNoteStatus('#+TITLE: T\n#+STATUS:\n')).toBeNull();
    expect(readNoteStatus('#+TITLE: T\n')).toBeNull();
  });

  it('reads the audience as the file spells it', () => {
    expect(readNoteAudience('#+TITLE: T\n#+AUDIENCE:  只给自己  \n')).toBe('只给自己');
    expect(readNoteAudience('#+TITLE: T\n')).toBeNull();
  });

  it('reads the other names a note answers to', () => {
    /*
     * `#+ALIASES:` is this application's keyword on Org's own extension point —
     * measured on Org 9.8.7, nothing in Emacs reads it, so a file carrying it is
     * still an ordinary Org file (`ADR-0196`).
     */
    expect(readNoteAliases('#+TITLE: T\n#+ALIASES: SR, spaced repetition\n')).toEqual([
      'SR',
      'spaced repetition',
    ]);
    // A Chinese keyboard produces the other comma, and a list of names is not
    // the place to be strict about which one somebody typed.
    expect(readNoteAliases('#+TITLE: T\n#+ALIASES: 甲，乙\n')).toEqual(['甲', '乙']);
    // The same name twice is one name, and an empty entry is not a name.
    expect(readNoteAliases('#+TITLE: T\n#+ALIASES: SR, sr, , ,间隔\n')).toEqual(['SR', '间隔']);
    expect(readNoteAliases('#+TITLE: T\n')).toEqual([]);
  });

  it('reads what produces a board’s output, and leaves it unsaid by default', () => {
    /*
     * `ADR-0141`: absence is not "nothing produces it" — it means the output is
     * the note the name resolves to, written by the agent pass the workbench has
     * offered since `ADR-0130`. A plugin id means the output is something that
     * plugin makes.
     */
    const text = [
      '#+TITLE: 技术调研',
      '#+OUTPUT: 技术调研幻灯片',
      '#+OUTPUT_BY: word-count',
      '',
      'body',
    ].join('\n');
    const note = parseNoteFile('notes/tech.org', text);

    expect(note?.output).toBe('技术调研幻灯片');
    expect(note?.outputBy).toBe('word-count');
    // Both keywords are header lines, so the body still starts where it did.
    expect(note?.body).toBe('body');
    expect(readNoteOutputBy('#+TITLE: T\n')).toBeNull();
    expect(readNoteOutputBy('#+TITLE: T\n#+OUTPUT_BY:   \n')).toBeNull();
  });

  it('reads the output a board is for, and says nothing when it does not name one', () => {
    /*
     * The line is a person's, written in Emacs as often as by this application
     * (`ADR-0132`): the output's *title*, which the workspace already resolves to
     * a file. A note that names none — every note that is not a board — says
     * `null` rather than guessing one.
     */
    const text = ['#+TITLE: 第三章 · 工作台', '#+STATUS: shaping', '#+OUTPUT: 第三章', '', 'body'].join(
      '\n',
    );
    const note = parseNoteFile('notes/chapter-3.org', text);

    expect(note?.output).toBe('第三章');
    // The keyword stays in the header; the body still starts where it did.
    expect(note?.body).toBe('body');
    expect(readNoteOutput('#+TITLE: T\n#+OUTPUT:   \n')).toBeNull();
    expect(readNoteOutput('#+TITLE: T\n')).toBeNull();
  });
});

describe('setNoteStatus', () => {
  it('opens a new note as a draft', () => {
    expect(serializeNote({ title: 'Plan', body: 'body', status: 'draft' })).toBe(
      '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n',
    );
  });

  it('writes the keyword after the title, and nothing else moves', () => {
    const text = '#+TITLE: Plan\n\nbody\n';

    expect(setNoteStatus(text, 'notes/plan.org', 'draft')).toBe(
      '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n',
    );
  });

  it('puts the keyword at the top of a file that has no title', () => {
    expect(setNoteStatus('just a thought\n', 'notes/idea.org', 'shaping')).toBe(
      '#+STATUS: shaping\njust a thought\n',
    );
  });

  it('replaces the state the file already had', () => {
    const text = '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n';

    expect(setNoteStatus(text, 'notes/plan.org', 'published')).toBe(
      '#+TITLE: Plan\n#+STATUS: published\n\nbody\n',
    );
  });

  it('removes the keyword, and the blank line it owned', () => {
    const text = '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n';

    expect(setNoteStatus(text, 'notes/plan.org', null)).toBe('#+TITLE: Plan\n\nbody\n');
    // Nothing to remove is not a change.
    expect(setNoteStatus('#+TITLE: Plan\n\nbody\n', 'notes/plan.org', null)).toBe(
      '#+TITLE: Plan\n\nbody\n',
    );
  });

  it('returns null for a path that is not a note', () => {
    expect(setNoteStatus('#+TITLE: T\n', 'journal/2026/2026-09-07.org', 'draft')).toBeNull();
  });

  it('writes the other names, one line, after the other keywords', () => {
    const text = '#+TITLE: Plan\n#+STATUS: draft\n#+AUDIENCE: 团队\n\nbody\n';

    expect(setNoteAliases(text, 'notes/plan.org', ['SR', 'spaced repetition'])).toBe(
      '#+TITLE: Plan\n#+STATUS: draft\n#+AUDIENCE: 团队\n#+ALIASES: SR, spaced repetition\n\nbody\n',
    );
    // Written the way it is read back: trimmed, folded, deduplicated.
    expect(setNoteAliases(text, 'notes/plan.org', ['  SR  ', 'sr', '间隔\n重复'])).toContain(
      '#+ALIASES: SR, 间隔 重复',
    );
  });

  it('removes the keyword when the list is emptied', () => {
    const text = '#+TITLE: Plan\n#+ALIASES: SR\n\nbody\n';

    expect(setNoteAliases(text, 'notes/plan.org', [])).toBe('#+TITLE: Plan\n\nbody\n');
    // Nothing to remove is not a change.
    expect(setNoteAliases('#+TITLE: Plan\n\nbody\n', 'notes/plan.org', [])).toBe(
      '#+TITLE: Plan\n\nbody\n',
    );
    expect(setNoteAliases(text, 'journal/2026/2026-09-07.org', ['SR'])).toBeNull();
  });

  it('keeps an alias out of the body', () => {
    // The preamble ends where the body begins: a keyword the note module owns
    // has to be one it recognises, or the line would be read as content.
    const note = parseNoteFile(
      'notes/plan.org',
      '#+TITLE: Plan\n#+ALIASES: SR\n\n正文第一行\n',
    );

    expect(note?.aliases).toEqual(['SR']);
    expect(note?.body).toBe('正文第一行');
  });
});

describe('setNoteAudience', () => {
  it('writes the audience after the status', () => {
    const text = '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n';

    expect(setNoteAudience(text, 'notes/plan.org', '团队')).toBe(
      '#+TITLE: Plan\n#+STATUS: draft\n#+AUDIENCE: 团队\n\nbody\n',
    );
  });

  it('folds a pasted line onto one and caps it', () => {
    const long = '很长的受众说明'.repeat(20);
    const next = setNoteAudience('#+TITLE: T\n', 'notes/t.org', `团队\n\n以及\t投资人  ${long}`);

    expect(next).not.toBeNull();
    expect(next?.split('\n')[1]).toMatch(/^#\+AUDIENCE: 团队 以及 投资人/);
    expect(next?.split('\n')[1]?.endsWith('…')).toBe(true);
  });

  it('removes the keyword when it is cleared', () => {
    const text = '#+TITLE: Plan\n#+STATUS: draft\n#+AUDIENCE: 团队\n\nbody\n';

    expect(setNoteAudience(text, 'notes/plan.org', '   ')).toBe(
      '#+TITLE: Plan\n#+STATUS: draft\n\nbody\n',
    );
  });
});

describe('setNoteOutput', () => {
  it('writes the output after the status and the audience', () => {
    // One order for every preamble fact this application owns, so a file it
    // wrote gains `#+TITLE:`, `#+STATUS:`, `#+AUDIENCE:`, `#+OUTPUT:` (`ADR-0027`,
    // `ADR-0132`).
    const text = '#+TITLE: 第三章 · 工作台\n#+STATUS: draft\n#+AUDIENCE: 自己\n\nbody\n';

    expect(setNoteOutput(text, 'notes/chapter-3.org', '第三章')).toBe(
      '#+TITLE: 第三章 · 工作台\n#+STATUS: draft\n#+AUDIENCE: 自己\n#+OUTPUT: 第三章\n\nbody\n',
    );
  });

  it('folds a pasted line onto one and caps it at a title', () => {
    const long = '很长的产出物名字'.repeat(30);
    const next = setNoteOutput('#+TITLE: T\n', 'notes/t.org', `第三章\n\n和它的名字  ${long}`);

    expect(next).not.toBeNull();
    expect(next?.split('\n')[1]).toMatch(/^#\+OUTPUT: 第三章 和它的名字/);
    expect(next?.split('\n')[1]?.endsWith('…')).toBe(true);
  });

  it('removes the keyword when it is cleared, and changes nothing when there was none', () => {
    const text = '#+TITLE: T\n#+STATUS: draft\n#+OUTPUT: 第三章\n\nbody\n';

    expect(setNoteOutput(text, 'notes/t.org', null)).toBe('#+TITLE: T\n#+STATUS: draft\n\nbody\n');
    expect(setNoteOutput('#+TITLE: T\n\nbody\n', 'notes/t.org', '   ')).toBe(
      '#+TITLE: T\n\nbody\n',
    );
  });

  it('returns null for a path that is not a note', () => {
    expect(setNoteOutput('#+TITLE: T\n', 'journal/2026/2026-09-07.org', '第三章')).toBeNull();
  });
});

describe('setNoteOutputBy', () => {
  it('writes the producer after the output, and removes it when cleared', () => {
    const text = '#+TITLE: 技术调研\n#+OUTPUT: 幻灯片\n\nbody\n';

    expect(setNoteOutputBy(text, 'notes/tech.org', 'word-count')).toBe(
      '#+TITLE: 技术调研\n#+OUTPUT: 幻灯片\n#+OUTPUT_BY: word-count\n\nbody\n',
    );
    expect(
      setNoteOutputBy(
        '#+TITLE: 技术调研\n#+OUTPUT: 幻灯片\n#+OUTPUT_BY: word-count\n\nbody\n',
        'notes/tech.org',
        null,
      ),
    ).toBe('#+TITLE: 技术调研\n#+OUTPUT: 幻灯片\n\nbody\n');
    // Nothing to remove is not a change, and a path that is not a note is not one either.
    expect(setNoteOutputBy('#+TITLE: T\n\nbody\n', 'notes/t.org', '   ')).toBe(
      '#+TITLE: T\n\nbody\n',
    );
    expect(setNoteOutputBy('#+TITLE: T\n', 'journal/2026/2026-09-07.org', 'x')).toBeNull();
  });
});

describe('replaceNoteBody', () => {
  it('keeps the header, including the blank line the user left', () => {
    expect(replaceNoteBody('#+TITLE: T\n\nold body\n', 'notes/t.org', 'new body')).toBe(
      '#+TITLE: T\n\nnew body\n',
    );
  });

  it('keeps every line in the file preamble outside the body write', () => {
    // The editor edits prose; file keywords remain part of the header even when
    // the title and its adjacent metadata are saved through a body-only path.
    expect(replaceNoteBody('#+TITLE: T\n#+FILETAGS: :a:\nold\n', 'notes/t.org', 'new')).toBe(
      '#+TITLE: T\n#+FILETAGS: :a:\nnew\n',
    );
  });

  it('does not invent a title for a file that has none', () => {
    // The whole file is the body, so a body edit is the only edit.
    expect(replaceNoteBody('just prose\n', 'notes/plain.org', 'changed')).toBe('changed\n');
  });

  it('drops a body that only has blank lines, leaving the header', () => {
    expect(replaceNoteBody('#+TITLE: T\n\nbody\n', 'notes/t.org', '   \n')).toBe('#+TITLE: T\n');
  });

  it('leaves an empty file empty', () => {
    expect(replaceNoteBody('', 'notes/empty.org', '')).toBe('');
  });

  it('returns null for a path that is not a note', () => {
    expect(replaceNoteBody('text', 'journal/2026/2026-09-07.org', 'body')).toBeNull();
  });

  it('is idempotent, so saving without an edit changes nothing', () => {
    const text = '#+TITLE: T\n\nbody\n';

    expect(replaceNoteBody(text, 'notes/t.org', 'body')).toBe(text);
  });

  it('keeps a blank line between a multi-keyword header and the body', () => {
    const text = ['#+TITLE: Reading notes', '#+AUTHOR: San', '', '* Notes', 'body'].join('\n');
    const body = parseNoteFile('notes/reading.org', text)?.body ?? '';

    expect(replaceNoteBody(text, 'notes/reading.org', body)).toBe(`${text}\n`);
  });

  it('does not use a title below other text as the start of the body', () => {
    const text = `${['Opening paragraph.', '', '#+TITLE: T', '', 'Later paragraph.'].join('\n')}\n`;

    expect(replaceNoteBody(text, 'notes/t.org', 'Opening paragraph.\n\nLater paragraph.')).toBe(text);
    expect(replaceNoteBody(text, 'notes/t.org', 'Changed.')).toBe('Changed.\n#+TITLE: T\n');
  });
});

describe('toggleNoteCheckboxOnLine', () => {
  const note = '#+TITLE: T\n\n- [ ] one\n- [x] two\n';

  it('toggles the line the body index points at, not the file index', () => {
    // The body starts two lines down; a caller counts from what the editor shows.
    expect(toggleNoteCheckboxOnLine(note, 'notes/t.org', 1)).toBe(
      '#+TITLE: T\n\n- [ ] one\n- [ ] two\n',
    );
    expect(toggleNoteCheckboxOnLine(note, 'notes/t.org', 0)).toBe(
      '#+TITLE: T\n\n- [X] one\n- [x] two\n',
    );
  });

  it('changes only the state character', () => {
    const text = '#+TITLE: T\n\n- [ ] keep  my   spacing\n';

    expect(toggleNoteCheckboxOnLine(text, 'notes/t.org', 0)).toBe(
      '#+TITLE: T\n\n- [X] keep  my   spacing\n',
    );
  });

  it('maps a body line to the file when the title is below other content', () => {
    const text = 'Opening paragraph.\n#+TITLE: T\n\n- [ ] one\n';

    expect(toggleNoteCheckboxOnLine(text, 'notes/t.org', 1)).toBe(
      'Opening paragraph.\n#+TITLE: T\n\n- [X] one\n',
    );
  });

  it('leaves a line that carries no checkbox alone', () => {
    expect(toggleNoteCheckboxOnLine(note, 'notes/t.org', 9)).toBe(note);
  });

  it('returns null for a path that is not a note', () => {
    expect(toggleNoteCheckboxOnLine(note, 'journal/2026/2026-09-07.org', 0)).toBeNull();
  });
});

describe('setNoteTaskState', () => {
  const note = ['#+TITLE: Chores', '', '- [ ] one', '- [-] two', ''].join('\n');

  it('writes the state onto the line the body index points at', () => {
    expect(setNoteTaskState(note, 'notes/chores.org', 0, 'doing')).toBe(
      ['#+TITLE: Chores', '', '- [-] one', '- [-] two', ''].join('\n'),
    );
    expect(setNoteTaskState(note, 'notes/chores.org', 1, 'done')).toBe(
      ['#+TITLE: Chores', '', '- [ ] one', '- [X] two', ''].join('\n'),
    );
  });

  it('reads task keywords from the file header even though the body omits them', () => {
    /*
     * A declaration in the structured preamble is still metadata about the
     * whole note, even though the editor no longer draws that preamble as prose.
     */
    const declared = ['#+TITLE: T', '', '#+TODO: TODO DOING | DONE', '* TODO Ship it', ''].join(
      '\n',
    );

    expect(setNoteTaskState(declared, 'notes/t.org', 0, 'doing')).toBe(
      ['#+TITLE: T', '', '#+TODO: TODO DOING | DONE', '* DOING Ship it', ''].join('\n'),
    );
  });

  it('returns null for a path that is not a note', () => {
    expect(setNoteTaskState(note, 'journal/2026/2026-09-07.org', 0, 'done')).toBeNull();
  });
});

describe('rescheduleNoteTask', () => {
  const note = [
    '#+TITLE: Chores',
    '',
    '* TODO Water the plants',
    '  DEADLINE: <2026-08-24 Mon +1w>',
    '',
  ].join('\n');

  it('moves the date of the headline the body index points at', () => {
    // The body starts two lines down, exactly as it does for a toggle.
    expect(rescheduleNoteTask(note, 'notes/chores.org', 0, '2026-09-14')).toBe(
      [
        '#+TITLE: Chores',
        '',
        '* TODO Water the plants',
        '  DEADLINE: <2026-09-21 Mon +1w>',
        '',
      ].join('\n'),
    );
  });

  it('leaves a note without a repeater as it was', () => {
    const once = '#+TITLE: T\n\n* TODO Ship it\n  DEADLINE: <2026-09-20 Sun>\n';

    expect(rescheduleNoteTask(once, 'notes/t.org', 0, '2026-09-14')).toBe(once);
  });

  it('returns null for a path that is not a note', () => {
    expect(rescheduleNoteTask(note, 'journal/2026/2026-09-07.org', 0, '2026-09-14')).toBeNull();
  });
});

describe('setNoteTitle', () => {
  it('replaces the title line and leaves the body alone', () => {
    expect(setNoteTitle('#+TITLE: Old\n\n- [ ] a task\n', 'notes/old.org', 'New')).toBe(
      '#+TITLE: New\n\n- [ ] a task\n',
    );
  });

  it('keeps other keywords where they are', () => {
    expect(
      setNoteTitle('#+FILETAGS: :x:\n#+TITLE: Old\n\nbody\n', 'notes/old.org', 'New'),
    ).toBe('#+FILETAGS: :x:\n#+TITLE: New\n\nbody\n');
  });

  it('gives a title to a hand-written file that had none', () => {
    // Renaming is the user asking for a title, so writing one is the answer.
    expect(setNoteTitle('just prose\n', 'notes/plain.org', 'Named')).toBe(
      '#+TITLE: Named\n\njust prose\n',
    );
  });

  it('writes just the title for an empty file', () => {
    expect(setNoteTitle('', 'notes/empty.org', 'Named')).toBe('#+TITLE: Named\n');
  });

  it('returns null for a path that is not a note', () => {
    expect(setNoteTitle('x', 'journal/2026/2026-09-07.org', 'T')).toBeNull();
  });

});

/*
 * The day a note asks to be looked at again (`ADR-0213`). One line, in the shape
 * this application already uses for note-level metadata; a value that is not a
 * day is refused rather than guessed.
 */
describe('the day a note asks for', () => {
  it('reads a `#+REVIEW:` line', () => {
    expect(readNoteReview('#+TITLE: x\n#+REVIEW: 2026-10-01\n\nbody')).toBe('2026-10-01');
    expect(readNoteReview('#+TITLE: x\n\nbody')).toBeNull();
  });

  it('refuses anything that is not a local day', () => {
    // A timestamp, a relative word, a typo: a date this application cannot read
    // is one it will not put in front of somebody, and the line stays as it was.
    expect(readNoteReview('#+REVIEW: 2026-10-01 09:00')).toBeNull();
    expect(readNoteReview('#+REVIEW: next week')).toBeNull();
    expect(readNoteReview('#+REVIEW: 2026-1-1')).toBeNull();
    expect(readNoteReview('#+REVIEW:')).toBeNull();
  });

  it('is carried by the note, so every list can see it', () => {
    expect(parseNoteFile('notes/x.org', '#+TITLE: x\n#+REVIEW: 2026-10-01\n\nbody')?.review).toBe(
      '2026-10-01',
    );
  });
});
