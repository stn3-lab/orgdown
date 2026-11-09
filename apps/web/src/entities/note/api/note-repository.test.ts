import { describe, expect, it } from 'vitest';
import { applyStep, createUndoStack } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import { withAdoptedNotes } from '@/shared/lib/workspace/adopted-notes';
import { createNoteRepository, type NoteRepository } from './note-repository';

const CREATED_AT = new Date(2026, 10, 2, 14, 30, 15);
const noteId = (sequence: number): string => `20261102-143015-${String(sequence)}`;
const bundlePath = (sequence: number): string => {
  const id = noteId(sequence);
  return `notes/2026-11-02/${id}/${id}.org`;
};

const repositoryAt = (storage: StoragePort): NoteRepository =>
  createNoteRepository(storage, { now: () => CREATED_AT });

describe('createNoteRepository', () => {
  it('starts empty', async () => {
    await expect(createNoteRepository(createMemoryStorage()).list()).resolves.toEqual([]);
  });

  it('creates a note and reads it back', async () => {
    const repository = repositoryAt(createMemoryStorage());

    const created = await repository.create({ title: 'Reading notes', body: 'first line' });

    expect(created.slug).toBe(noteId(1));
    await expect(repository.read(noteId(1))).resolves.toEqual({
      slug: noteId(1),
      source: '#+TITLE: Reading notes\n#+STATUS: draft\n\nfirst line\n',
      title: 'Reading notes',
      subtitle: null,
      body: 'first line',
      bodySourceLines: [3],
      // A note the application creates opens as a draft (`ADR-0027`).
      status: 'draft',
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
  });

  it('does not overwrite a note with the same title', async () => {
    const repository = repositoryAt(createMemoryStorage());

    await repository.create({ title: 'Ideas', body: 'first' });
    const second = await repository.create({ title: 'Ideas', body: 'second' });

    expect(second.slug).toBe(noteId(2));
    expect((await repository.read(noteId(1)))?.body).toBe('first');
    expect((await repository.read(noteId(2)))?.body).toBe('second');
  });

  it('still reads and writes a flat note whose name looks like a bundle id', async () => {
    /*
     * Notes created before bundles used the same timestamp shape as a file
     * name. The canonical bundle path must not hide the file that is already
     * there, and a save must not create a second copy under the new layout.
     */
    const flat = `notes/${noteId(1)}.org`;
    const storage = createMemoryStorage({
      [flat]: '#+TITLE: Written before bundles\n\nkept\n',
    });
    const repository = repositoryAt(storage);

    await expect(repository.read(noteId(1))).resolves.toMatchObject({
      slug: noteId(1),
      title: 'Written before bundles',
      body: 'kept',
    });
    await expect(repository.save(noteId(1), 'edited')).resolves.toBe(true);
    await expect(storage.readText(flat)).resolves.toContain('edited');
    await expect(storage.readText(bundlePath(1))).resolves.toBeNull();
  });

  it('creates a batch as one action, and does not let one title overwrite another', async () => {
    const history = createUndoStack();
    const storage = createMemoryStorage();
    const repository = createNoteRepository(storage, { history, now: () => CREATED_AT });

    const created = await repository.createMany([
      { title: '读书笔记', body: '第一篇' },
      { title: '读书笔记', body: '第二篇' },
      { title: '另一篇', body: '第三篇' },
    ]);

    // Paths are claimed as they are used: for an import, one file quietly
    // replacing another would be a silent loss.
    expect(created.map((note) => note.slug)).toEqual([noteId(1), noteId(2), noteId(3)]);
    await expect(storage.readText(bundlePath(1))).resolves.toContain('第一篇');
    await expect(storage.readText(bundlePath(2))).resolves.toContain('第二篇');
    // One decision, one step: bringing twenty notes in is not twenty `Cmd+Z`s.
    expect(history.depth).toBe(1);

    const step = history.undo();
    if (step === null) {
      throw new Error('An import of three notes must be undoable.');
    }
    await applyStep(storage, step, 'before');
    await expect(repository.list()).resolves.toEqual([]);
  });

  it('writes a file that other Org tools can read', async () => {
    const storage = createMemoryStorage();
    await repositoryAt(storage).create({ title: 'Plain', body: 'body text' });

    await expect(storage.readText(bundlePath(1))).resolves.toBe(
      '#+TITLE: Plain\n#+STATUS: draft\n\nbody text\n',
    );
  });

  it('prepares each imported note after its stable id is known', async () => {
    const storage = createMemoryStorage();
    const repository = repositoryAt(storage);

    const created = await repository.createMany(
      [
        { title: 'One', body: '[[file:media/a.png]]' },
        { title: 'Two', body: '[[file:media/b.png]]' },
      ],
      {
        prepare: async (note, index) =>
          note.body.replace('media/', `notes/${note.slug}/assets/${String(index)}-`),
      },
    );

    expect(created.map((note) => note.slug)).toEqual([noteId(1), noteId(2)]);
    await expect(storage.readText(bundlePath(1))).resolves.toContain(
      `notes/${noteId(1)}/assets/0-a.png`,
    );
    await expect(storage.readText(bundlePath(2))).resolves.toContain(
      `notes/${noteId(2)}/assets/1-b.png`,
    );
  });

  it('moves a repeating task on, and reports when there was nothing to move', async () => {
    const storage = createMemoryStorage({
      'notes/chores.org': [
        '#+TITLE: Chores',
        '',
        '* TODO Water the plants',
        '  DEADLINE: <2026-08-24 Mon +1w>',
        '',
      ].join('\n'),
      'notes/once.org': '#+TITLE: Once\n\n* TODO Ship it\n  DEADLINE: <2026-09-20 Sun>\n',
    });
    const repository = createNoteRepository(storage);

    await expect(repository.rescheduleTask('chores', 0, '2026-09-14')).resolves.toBe(true);
    await expect(storage.readText('notes/chores.org')).resolves.toContain(
      'DEADLINE: <2026-09-21 Mon +1w>',
    );

    // A task that happens once has no next occurrence, so nothing is written.
    await expect(repository.rescheduleTask('once', 0, '2026-09-14')).resolves.toBe(false);
    await expect(storage.readText('notes/once.org')).resolves.toContain(
      'DEADLINE: <2026-09-20 Sun>',
    );
  });

  it('lists notes by title', async () => {
    const repository = createNoteRepository(createMemoryStorage());
    await repository.create({ title: 'Zebra', body: '' });
    await repository.create({ title: 'Apple', body: '' });

    expect((await repository.list()).map((note) => note.title)).toEqual(['Apple', 'Zebra']);
  });

  it('ignores unrelated files under the notes directory', async () => {
    const storage = createMemoryStorage({ 'notes/README.md': 'not a note' });
    const repository = createNoteRepository(storage);

    await expect(repository.list()).resolves.toEqual([]);
  });

  it('saves a new body while keeping the title', async () => {
    const repository = repositoryAt(createMemoryStorage());
    await repository.create({ title: 'Keep me', body: 'before' });

    await expect(repository.save(noteId(1), 'after')).resolves.toBe(true);

    expect(await repository.read(noteId(1))).toEqual({
      slug: noteId(1),
      source: '#+TITLE: Keep me\n#+STATUS: draft\n\nafter\n',
      title: 'Keep me',
      subtitle: null,
      body: 'after',
      bodySourceLines: [3],
      status: 'draft',
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
  });

  it('reports a save to a note that does not exist', async () => {
    await expect(
      createNoteRepository(createMemoryStorage()).save('missing', 'body'),
    ).resolves.toBe(false);
  });

  it('names the output a board is for, and reads it back', async () => {
    /*
     * `#+OUTPUT:` is a line in the board's own preamble (`ADR-0132`), so it
     * travels with the file, is queryable with `prop:OUTPUT=…`, and can be
     * written by hand in Emacs — the same three things `#+STATUS:` and
     * `#+AUDIENCE:` promise (`ADR-0027`).
     */
    const storage = createMemoryStorage({ 'notes/chapter.org': '#+TITLE: 章节\n\nbody\n' });
    const repository = createNoteRepository(storage);

    await expect(repository.setOutput('chapter', '第三章')).resolves.toBe(true);
    await expect(storage.readText('notes/chapter.org')).resolves.toBe(
      '#+TITLE: 章节\n#+OUTPUT: 第三章\n\nbody\n',
    );
    expect((await repository.read('chapter'))?.output).toBe('第三章');

    // Clearing it is a write too, and saves the file the line it was on.
    await expect(repository.setOutput('chapter', null)).resolves.toBe(true);
    await expect(storage.readText('notes/chapter.org')).resolves.toBe(
      '#+TITLE: 章节\n\nbody\n',
    );
    // Nothing to remove is not a change.
    await expect(repository.setOutput('chapter', null)).resolves.toBe(false);
    // A note that is not there cannot be named for anything.
    await expect(repository.setOutput('missing', '第三章')).resolves.toBe(false);
  });

  it('names the plugin that produces a board’s output, and clears it again', async () => {
    /*
     * `#+OUTPUT_BY:` sits beside `#+OUTPUT:` and is a plugin **id**, kept as the
     * file spells it (`ADR-0141`). It stays a name after the plugin is gone —
     * uninstalling is not a reason to lose the decision — so this seam writes and
     * reads text, and never consults what is installed.
     */
    const storage = createMemoryStorage({
      'notes/chapter.org': '#+TITLE: 章节\n#+OUTPUT: 幻灯片\n\nbody\n',
    });
    const repository = createNoteRepository(storage);

    await expect(repository.setOutputBy('chapter', 'word-count')).resolves.toBe(true);
    await expect(storage.readText('notes/chapter.org')).resolves.toBe(
      '#+TITLE: 章节\n#+OUTPUT: 幻灯片\n#+OUTPUT_BY: word-count\n\nbody\n',
    );
    expect((await repository.read('chapter'))?.outputBy).toBe('word-count');

    // Clearing it is one write, and it takes only that line.
    await expect(repository.setOutputBy('chapter', null)).resolves.toBe(true);
    await expect(storage.readText('notes/chapter.org')).resolves.toBe(
      '#+TITLE: 章节\n#+OUTPUT: 幻灯片\n\nbody\n',
    );
    expect((await repository.read('chapter'))?.outputBy).toBeNull();
    // Nothing to remove is not a change, and a note that is not there cannot name
    // a producer.
    await expect(repository.setOutputBy('chapter', null)).resolves.toBe(false);
    await expect(repository.setOutputBy('missing', 'word-count')).resolves.toBe(false);
  });

  it('leaves a hand-written header byte for byte when the body is edited', async () => {
    const storage = createMemoryStorage({
      'notes/hand.org': '#+TITLE: Hand\n#+FILETAGS: :x:\nbody text\n',
    });
    const repository = createNoteRepository(storage);
    const note = await repository.read('hand');

    await repository.save('hand', `${note?.body}\nadded line`);

    // The editor owns the body. Rewriting the header would reformat lines the
    // user never touched, which is the opposite of the local-first promise.
    await expect(storage.readText('notes/hand.org')).resolves.toBe(
      '#+TITLE: Hand\n#+FILETAGS: :x:\nbody text\nadded line\n',
    );
  });

  it('does not invent a title for a hand-written note that has none', async () => {
    const storage = createMemoryStorage({ 'notes/plain.org': 'just prose\n' });
    const repository = createNoteRepository(storage);

    await repository.save('plain', 'just prose\nand a second line');

    await expect(storage.readText('notes/plain.org')).resolves.toBe(
      'just prose\nand a second line\n',
    );
  });

  it('deletes a note', async () => {
    const repository = createNoteRepository(createMemoryStorage());
    await repository.create({ title: 'Temporary', body: '' });

    await repository.remove('temporary');

    await expect(repository.read('temporary')).resolves.toBeNull();
  });

  it('renames the display title without moving the file', async () => {
    const storage = createMemoryStorage({ 'notes/old-title.org': '#+TITLE: Old title\n\nbody\n' });
    const repository = createNoteRepository(storage);

    const renamed = await repository.rename('old-title', 'New title');

    expect(renamed).toEqual({
      slug: 'old-title',
      source: '#+TITLE: New title\n\nbody\n',
      title: 'New title',
      subtitle: null,
      body: 'body',
      bodySourceLines: [2],
      // A hand-written note keeps saying nothing (`ADR-0027`).
      status: null,
      audience: null,
      aliases: [],
      review: null,
      output: null,
      outputBy: null,
    });
    await expect(storage.readText('notes/old-title.org')).resolves.toBe(
      '#+TITLE: New title\n\nbody\n',
    );
    await expect(storage.readText('notes/new-title.org')).resolves.toBeNull();
  });

  it('leaves references behind rather than rewriting other files', async () => {
    // ADR-0002: the user's files are theirs. A rename must not edit them.
    const storage = createMemoryStorage({
      'notes/old-title.org': '#+TITLE: Old title\n\nbody\n',
      'journal/2026/2026-01-05.org': '* 09:15 see orgdown://note/old-title\n',
    });
    const repository = createNoteRepository(storage);

    await repository.rename('old-title', 'New title');

    await expect(storage.readText('journal/2026/2026-01-05.org')).resolves.toBe(
      '* 09:15 see orgdown://note/old-title\n',
    );
  });

  it('keeps the file when only the title text changed', async () => {
    const storage = createMemoryStorage({ 'notes/reading.org': '#+TITLE: reading\n\nbody\n' });
    const repository = createNoteRepository(storage);

    await repository.rename('reading', 'Reading');

    await expect(storage.readText('notes/reading.org')).resolves.toBe(
      '#+TITLE: Reading\n\nbody\n',
    );
  });

  it('writes complete source for an information-margin edit and records it', async () => {
    const history = createUndoStack();
    const storage = createMemoryStorage({
      'notes/source.org': '#+TITLE: Source\n#+AUTHOR: San\n\nbody\n',
    });
    const repository = createNoteRepository(storage, { history });

    await expect(
      repository.saveSource(
        'source',
        '#+TITLE: Source\n#+AUTHOR: Someone else\n\nbody changed in the draft\n',
      ),
    ).resolves.toBe(true);

    await expect(storage.readText('notes/source.org')).resolves.toBe(
      '#+TITLE: Source\n#+AUTHOR: Someone else\n\nbody changed in the draft\n',
    );
    expect(history.depth).toBe(1);
    await expect(repository.saveSource('missing', '#+TITLE: Missing\n')).resolves.toBe(false);
  });

  it('allows the same display title because identity is the stable id', async () => {
    const storage = createMemoryStorage({
      'notes/one.org': '#+TITLE: one\n\nfirst\n',
      'notes/two.org': '#+TITLE: two\n\nsecond\n',
    });
    const repository = createNoteRepository(storage);

    const renamed = await repository.rename('two', 'one');

    expect(renamed?.slug).toBe('two');
    await expect(repository.read('one')).resolves.toMatchObject({ body: 'first' });
    await expect(repository.read('two')).resolves.toMatchObject({ title: 'one', body: 'second' });
  });

  it('reports a rename of a note that does not exist', async () => {
    await expect(
      createNoteRepository(createMemoryStorage()).rename('missing', 'anything'),
    ).resolves.toBeNull();
  });
});

describe('note edits and the workspace history', () => {
  it('adds a section to the end, leaving the rest of the note alone', async () => {
    const { repository, storage } = harness({
      'notes/reading.org': '#+TITLE: Reading notes\n\nfirst paragraph\n',
    });

    await expect(
      repository.append('reading', '* 问：排期是什么时候定的？\n\n排期是周一确认的 [1]。'),
    ).resolves.toBe(true);

    /*
     * Filing an answer where it belongs: the note keeps what it had, and the
     * answer arrives as a section — so the outline and the anchors see it.
     */
    await expect(storage.readText('notes/reading.org')).resolves.toBe(
      [
        '#+TITLE: Reading notes',
        '',
        'first paragraph',
        '',
        '* 问：排期是什么时候定的？',
        '',
        '排期是周一确认的 [1]。',
        '',
      ].join('\n'),
    );
  });

  it('writes the section into a note that had no body', async () => {
    const { repository, storage } = harness({ 'notes/empty.org': '#+TITLE: Empty\n' });

    await repository.append('empty', '* 一条结论');

    await expect(storage.readText('notes/empty.org')).resolves.toBe(
      '#+TITLE: Empty\n\n* 一条结论\n',
    );
  });

  it('appends nothing when there is nothing to append', async () => {
    const { repository } = harness({ 'notes/reading.org': '#+TITLE: Reading\n\nbody\n' });

    await expect(repository.append('reading', '   \n')).resolves.toBe(false);
  });

  it('is undoable like every other note write', async () => {
    const { repository, storage, history } = harness({
      'notes/reading.org': '#+TITLE: Reading\n\nbody\n',
    });
    await repository.append('reading', '* added');

    const step = history.undo();
    if (step === null) {
      throw new Error('Appending must be undoable.');
    }
    await applyStep(storage, step, 'before');

    await expect(storage.readText('notes/reading.org')).resolves.toBe(
      '#+TITLE: Reading\n\nbody\n',
    );
  });

  /** Builds a repository that records into a history the test can drive. */
  const harness = (files: Record<string, string> = {}) => {
    const storage = createMemoryStorage(files);
    const history = createUndoStack();
    const repository: NoteRepository = createNoteRepository(storage, {
      history,
      now: () => CREATED_AT,
    });
    return { storage, history, repository };
  };

  it('records an edit as the file before and after', async () => {
    const { repository, history } = harness({ 'notes/draft.org': '#+TITLE: Draft\n\nbefore\n' });

    await repository.save('draft', 'after');

    expect(history.undo()).toEqual({
      edits: [
        {
          path: 'notes/draft.org',
          before: '#+TITLE: Draft\n\nbefore\n',
          after: '#+TITLE: Draft\n\nafter\n',
        },
      ],
    });
  });

  it('records nothing when the body did not change', async () => {
    const { repository, history } = harness({ 'notes/draft.org': '#+TITLE: Draft\n\nbefore\n' });

    await repository.save('draft', 'before');

    // Undo should not have to step through writes that never happened.
    expect(history.canUndo).toBe(false);
  });

  it('remembers a creation as "there was no file"', async () => {
    const { repository, history } = harness();

    await repository.create({ title: 'New', body: 'body' });

    // A step, even when it wrote one file: a creation is still an action.
    expect(history.undo()?.edits).toEqual([
      {
        path: bundlePath(1),
        before: null,
        after: '#+TITLE: New\n#+STATUS: draft\n\nbody\n',
      },
    ]);
  });

  it('restores a deleted note when the edit is applied back', async () => {
    const { repository, storage, history } = harness({
      'notes/draft.org': '#+TITLE: Draft\n\nbody\n',
    });
    await repository.remove('draft');
    await expect(storage.readText('notes/draft.org')).resolves.toBeNull();

    const step = history.undo();
    if (step === null) {
      throw new Error('Deleting a note must be undoable.');
    }
    await applyStep(storage, step, 'before');

    await expect(storage.readText('notes/draft.org')).resolves.toBe('#+TITLE: Draft\n\nbody\n');
  });

  describe('modifiedTimes', () => {
    /** A carrier that counts how often a time was asked for. */
    const counting = () => {
      let asked = 0;
      const storage = createMemoryStorage();
      const counted: typeof storage = {
        ...storage,
        modifiedAt: (path) => {
          asked += 1;
          return storage.modifiedAt?.(path) ?? Promise.resolve(null);
        },
      };
      return { storage: counted, asked: () => asked };
    };

    it('answers with the time each note was written', async () => {
      const { storage } = counting();
      const repository = repositoryAt(storage);
      await repository.create({ title: 'Alpha', body: 'a' });
      await repository.create({ title: 'Beta', body: 'b' });

      const times = await repository.modifiedTimes();

      expect([...times.keys()].sort()).toEqual([noteId(1), noteId(2)]);
      expect(times.get(noteId(1))).toBeGreaterThan(0);
    });

    it('asks once while nothing has written', async () => {
      const { storage, asked } = counting();
      const repository = createNoteRepository(storage);
      await repository.create({ title: 'Alpha', body: 'a' });

      await repository.modifiedTimes();
      const afterFirst = asked();
      await repository.modifiedTimes();

      /*
       * The list asks for its order again on every change, and a folder costs
       * one read per note: asking twice for the same answer is what that would
       * spend.
       */
      expect(asked()).toBe(afterFirst);
    });

    it('asks again once something has been written', async () => {
      const { storage, asked } = counting();
      const repository = createNoteRepository(storage);
      await repository.create({ title: 'Alpha', body: 'a' });
      await repository.modifiedTimes();
      const before = asked();

      await repository.create({ title: 'Beta', body: 'b' });
      await repository.modifiedTimes();

      expect(asked()).toBeGreaterThan(before);
    });

    it('has nothing to say on a carrier that cannot answer', async () => {
      // A carrier without the method at all, which is how one that cannot tell
      // the time looks (`ADR-0020`).
      const without: StoragePort = { ...createMemoryStorage() };
      delete without.modifiedAt;

      await expect(createNoteRepository(without).modifiedTimes()).resolves.toEqual(new Map());
    });
  });
});

/*
 * A workspace somebody kept before this application existed (`ADR-0293`).
 *
 * The repository is unchanged by adoption — that is the point of applying it to
 * the carrier — so what these cases hold down is the promise the *carrier*
 * makes: every path is a `notes/` path, and every one of them lands on a file
 * that was already there.
 */
describe('a workspace adopted from an Org folder', () => {
  const folder = () =>
    withAdoptedNotes(
      createMemoryStorage({
        'linux.org': '#+TITLE: Linux\n\nkernel',
        'books/thinking.org': '#+TITLE: Thinking\n\nslow',
        'journal/2026/2026-10-31.org': '#+TITLE: day\n',
      }),
    );

  it('lists the Org files that were already there', async () => {
    const repository = createNoteRepository(folder());

    const notes = await repository.list();

    expect(notes.map((note) => [note.slug, note.title])).toEqual([
      ['linux', 'Linux'],
      ['thinking', 'Thinking'],
    ]);
  });

  it('lists notes in the notes directory together with the older Org files', async () => {
    const storage = withAdoptedNotes(
      createMemoryStorage({
        [bundlePath(1)]: '#+TITLE: Application note\n\nnew layout',
        'articles/kernel.org': '#+TITLE: Kernel\n\nold layout',
        'journal/2026/2026-10-31.org': '#+TITLE: day\n',
      }),
    );
    const repository = createNoteRepository(storage);

    const notes = await repository.list();

    expect(notes.map((note) => [note.slug, note.title])).toEqual([
      [noteId(1), 'Application note'],
      ['kernel', 'Kernel'],
    ]);
  });

  it('writes a save back to the file it was read from', async () => {
    const raw = createMemoryStorage({ 'linux.org': '#+TITLE: Linux\n\nkernel' });
    const repository = createNoteRepository(withAdoptedNotes(raw));

    await expect(repository.save('linux', 'kernel and shells')).resolves.toBe(true);

    expect(await raw.readText('linux.org')).toContain('kernel and shells');
    // Nothing was created beside it: adoption reads, it does not migrate.
    expect(await raw.list('notes')).toEqual([]);
  });

  it('creates a new note in its own dated bundle', async () => {
    const raw = createMemoryStorage({ 'linux.org': '#+TITLE: Linux\n\nkernel' });
    const repository = createNoteRepository(withAdoptedNotes(raw), {
      now: () => CREATED_AT,
    });

    const created = await repository.create({ title: 'Fresh', body: 'a first line' });

    expect(created.slug).toBe(noteId(1));
    expect(await raw.readText(bundlePath(1))).toContain('#+TITLE: Fresh');
    expect(await raw.list('notes')).toEqual([bundlePath(1)]);
  });

  it('renames the display title of the file that is there', async () => {
    const raw = createMemoryStorage({ 'linux.org': '#+TITLE: Linux\n\nkernel' });
    const repository = createNoteRepository(withAdoptedNotes(raw));

    await repository.rename('linux', 'Linux Kernel');

    expect(await raw.readText('linux.org')).toContain('#+TITLE: Linux Kernel');
    expect(await raw.readText('linux-kernel.org')).toBeNull();
  });
});
