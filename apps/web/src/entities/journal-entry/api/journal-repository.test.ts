import { describe, expect, it } from 'vitest';
import {
  applyStep,
  clockIn,
  clockOut,
  createUndoStack,
  documentId,
  parseNoteFile,
  taskClockIntervals,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { createChangeSignal } from '@/shared/lib/workspace/change-signal';
import { createNoteRepository } from '@/entities/note/api/note-repository';
import { createJournalRepository, SEARCH_LIMIT, taskClockKey } from './journal-repository';

/** Local-time constructor so assertions do not depend on the machine timezone. */
const at = (year: number, month: number, day: number, hour = 9, minute = 15): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

interface Harness {
  readonly repository: ReturnType<typeof createJournalRepository>;
  readonly storage: ReturnType<typeof createMemoryStorage>;
  /** Advances the injected clock. */
  readonly setNow: (value: string) => void;
}

/**
 * Builds a repository over in-memory storage with a controllable clock.
 * @param granularity - Journal granularity to use.
 * @returns The repository, its storage and the clock setter.
 */
const harness = (granularity: 'daily' | 'weekly' = 'weekly'): Harness => {
  let current = at(2026, 9, 7);
  /*
   * The carrier gets the same clock the repository does: a file's own time is
   * part of what a document *is* here (a note's day, a feed's `LAST-MODIFIED`),
   * so a test that can move the clock has to move both or the two disagree.
   */
  const storage = createMemoryStorage({}, () => Date.parse(current));
  const repository = createJournalRepository(storage, granularity, { now: () => current });
  return { repository, storage, setNow: (value) => { current = value; } };
};

describe('createJournalRepository', () => {
  it('reports no buckets for an empty workspace', async () => {
    await expect(harness().repository.listBuckets()).resolves.toEqual([]);
  });

  it('creates a bucket for the capture and reads it back', async () => {
    const { repository, storage } = harness();

    await repository.capture('Buy oat milk');

    const buckets = await repository.listBuckets();
    expect(buckets.map((bucket) => bucket.path)).toEqual(['journal/2026/2026-09-07.org']);
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      '#+TITLE: 2026-09-07',
    );
  });

  it('writes the origin of a capture that was taken from another entry', async () => {
    const { repository, storage } = harness();

    await repository.capture('关于间隔重复的想法', { capturedFrom: 'orgdown://journal/8a1b' });

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      ':CAPTURED_FROM: orgdown://journal/8a1b',
    );
    const [ref] = await repository.readEntries(await repository.listBuckets());
    expect(ref?.entry.capturedFrom).toBe('orgdown://journal/8a1b');
  });

  it('writes no origin for a capture that came from nowhere in particular', async () => {
    const { repository, storage } = harness();

    await repository.capture('凭空想到的');

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.not.toContain(
      'CAPTURED_FROM',
    );
  });

  it('records which plugin proposed a capture, by id', async () => {
    const { repository, storage } = harness();

    await repository.capture('把昨天那篇也读一遍', { proposedBy: 'word-count' });

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      ':PROPOSED_BY: word-count',
    );
    const [ref] = await repository.readEntries(await repository.listBuckets());
    expect(ref?.entry.proposedBy).toBe('word-count');
  });

  it('writes no proposer for a capture the user made', async () => {
    const { repository, storage } = harness();

    await repository.capture('自己写的');

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.not.toContain(
      'PROPOSED_BY',
    );
  });

  it('groups a week of captures into one file and sorts them newest first', async () => {
    const { repository, setNow } = harness();

    await repository.capture('Monday thought');
    setNow(at(2026, 9, 9, 18, 30));
    await repository.capture('Wednesday thought');

    const buckets = await repository.listBuckets();
    expect(buckets).toHaveLength(1);

    const entries = await repository.readEntries(buckets);
    expect(entries.map((ref) => ref.entry.content)).toEqual([
      'Wednesday thought',
      'Monday thought',
    ]);
  });

  it('routes a capture to the bucket that contains its timestamp', async () => {
    const { repository, setNow } = harness();

    setNow(at(2027, 1, 1, 22, 0));
    await repository.capture('New year');

    const buckets = await repository.listBuckets();
    expect(buckets.map((bucket) => bucket.id)).toEqual(['2026-12-28']);
  });

  it('reads a day-named file this workspace would not have written', async () => {
    /*
     * A journal from when the workspace was `daily`, read after somebody
     * switched it to weeks — or one written in Emacs at the same time. The
     * setting says where new entries go; it cannot be the reason text that is
     * sitting on disk is invisible (`ADR-0186`, `ADR-0002`).
     */
    const storage = createMemoryStorage(
      {
        'journal/2026/2026-09-16.org': [
          '#+TITLE: 2026-09-16',
          '',
          '* 2026-09-16 Wednesday',
          '** 09:00 星期三的一句话',
          '  :PROPERTIES:',
          '  :ID: wednesday-entry',
          `  :CREATED: ${at(2026, 9, 16, 9, 0)}`,
          `  :UPDATED: ${at(2026, 9, 16, 9, 0)}`,
          '  :END:',
          '  写在别处的正文',
          '',
        ].join('\n'),
      },
      () => Date.parse(at(2026, 9, 20)),
    );
    const repository = createJournalRepository(storage, 'weekly', { now: () => at(2026, 9, 20) });
    const buckets = await repository.listBuckets();

    expect(buckets.map((bucket) => bucket.path)).toEqual(['journal/2026/2026-09-16.org']);

    const entries = await repository.readEntries(buckets);
    expect(entries.map((ref) => ref.entry.content)).toEqual(['星期三的一句话\n写在别处的正文']);
    // The day is the entry's own, and the bucket it is filed under is the file
    // it is really in — not the week this workspace would have written.
    expect(entries.map((ref) => ref.entry.day)).toEqual(['2026-09-16']);
    expect(entries.map((ref) => ref.bucket.id)).toEqual(['2026-09-16']);
  });

  it('records the source URL of a link capture', async () => {
    const { repository } = harness();

    await repository.capture('Read this', { sourceUrl: 'https://example.com' });

    const entries = await repository.readEntries(await repository.listBuckets());
    expect(entries[0].entry.sourceUrl).toBe('https://example.com');
  });

  it('ignores an empty capture', async () => {
    const { repository } = harness();

    await repository.capture('   \n ');

    await expect(repository.listBuckets()).resolves.toEqual([]);
  });

  it('edits an entry without disturbing its neighbour', async () => {
    const { repository, setNow } = harness();
    await repository.capture('First');
    setNow(at(2026, 9, 9, 18, 30));
    await repository.capture('Second');

    const before = await repository.readEntries(await repository.listBuckets());
    const target = before.find((ref) => ref.entry.content === 'First');
    if (target === undefined) {
      throw new Error('Fixture entry was not captured.');
    }

    setNow(at(2026, 9, 10, 8, 0));
    await repository.update(target, 'First, edited');

    const after = await repository.readEntries(await repository.listBuckets());
    expect(after.map((ref) => ref.entry.content)).toEqual(['Second', 'First, edited']);
    expect(after[1].entry.createdAt).toBe(at(2026, 9, 7));
    expect(after[1].entry.updatedAt).toBe(at(2026, 9, 10, 8, 0));
  });

  it('deletes only the requested entry', async () => {
    const { repository } = harness();
    await repository.capture('Keep me');
    await repository.capture('Delete me');

    const entries = await repository.readEntries(await repository.listBuckets());
    const target = entries.find((ref) => ref.entry.content === 'Delete me');
    if (target === undefined) {
      throw new Error('Fixture entry was not captured.');
    }

    await repository.remove(target);

    const after = await repository.readEntries(await repository.listBuckets());
    expect(after.map((ref) => ref.entry.content)).toEqual(['Keep me']);
  });

  it('writes daily buckets without a date section', async () => {
    const { repository, storage } = harness('daily');

    await repository.capture('One day');

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      '* 09:15 One day',
    );
  });

  it('reorders entries within a day', async () => {
    const { repository, setNow } = harness();
    setNow(at(2026, 9, 9, 9, 15));
    await repository.capture('First');
    setNow(at(2026, 9, 9, 18, 30));
    await repository.capture('Second');

    const before = await repository.readEntries(await repository.listBuckets());
    // Newest-first on write, so the older entry is the one that can move up.
    expect(before.map((ref) => ref.entry.content)).toEqual(['Second', 'First']);

    const target = before.find((ref) => ref.entry.content === 'First');
    if (target === undefined) {
      throw new Error('Fixture entry was not captured.');
    }

    await repository.move(target, 'up');

    const after = await repository.readEntries(await repository.listBuckets());
    expect(after.map((ref) => ref.entry.content)).toEqual(['First', 'Second']);
  });
});

describe('undo and redo', () => {
  it('reports nothing to undo on a fresh repository', async () => {
    const { repository } = harness();

    await expect(repository.undo()).resolves.toBe(false);
    await expect(repository.redo()).resolves.toBe(false);
  });

  it('undoes a capture and redoes it', async () => {
    const { repository } = harness();
    await repository.capture('captured');

    await expect(repository.undo()).resolves.toBe(true);
    await expect(repository.readEntries(await repository.listBuckets())).resolves.toEqual([]);

    await expect(repository.redo()).resolves.toBe(true);
    const entries = await repository.readEntries(await repository.listBuckets());
    expect(entries.map((ref) => ref.entry.content)).toEqual(['captured']);
  });

  it('removes the file a first capture created, rather than emptying it', async () => {
    const { repository, storage } = harness();
    await repository.capture('the first of the week');
    const [bucket] = await repository.listBuckets();

    await repository.undo();

    // An empty file is still a file: it would show up in the workspace and in
    // every listing, which is why the history remembers "there was nothing".
    await expect(storage.readText(bucket.path)).resolves.toBeNull();
    await expect(repository.listBuckets()).resolves.toEqual([]);
  });

  it('restores a deleted entry', async () => {
    const { repository } = harness();
    await repository.capture('keep me safe');
    const [target] = await repository.readEntries(await repository.listBuckets());

    await repository.remove(target);
    await expect(repository.readEntries(await repository.listBuckets())).resolves.toEqual([]);

    await repository.undo();

    // The whole file is restored, so content and identity both survive.
    const restored = await repository.readEntries(await repository.listBuckets());
    expect(restored.map((ref) => ref.entry.content)).toEqual(['keep me safe']);
    expect(restored[0].entry.id).toBe(target.entry.id);
  });

  it('reverts an edit and a move', async () => {
    const { repository, setNow } = harness();
    setNow(at(2026, 9, 9, 9, 0));
    await repository.capture('First');
    setNow(at(2026, 9, 9, 18, 0));
    await repository.capture('Second');

    const before = await repository.readEntries(await repository.listBuckets());
    const older = before.find((ref) => ref.entry.content === 'First');
    if (older === undefined) {
      throw new Error('Fixture entry was not captured.');
    }

    await repository.move(older, 'up');
    await repository.undo();

    const afterUndo = await repository.readEntries(await repository.listBuckets());
    expect(afterUndo.map((ref) => ref.entry.content)).toEqual(['Second', 'First']);

    await repository.update(afterUndo[0], 'Second, edited');
    await repository.undo();

    const afterEditUndo = await repository.readEntries(await repository.listBuckets());
    expect(afterEditUndo.map((ref) => ref.entry.content)).toEqual(['Second', 'First']);
  });

  it('walks back several steps in order', async () => {
    const { repository } = harness();
    await repository.capture('one');
    await repository.capture('two');

    await repository.undo();
    await repository.undo();

    await expect(repository.readEntries(await repository.listBuckets())).resolves.toEqual([]);
  });

  it('lets derived views see an undo', async () => {
    const { repository } = harness();
    await repository.capture('findable text');
    // Build the snapshot, so the undo has something stale to contradict.
    await expect(repository.search('findable')).resolves.toHaveLength(1);

    await repository.undo();

    // A search that still answers would be reading a cache of a file that no
    // longer says that.
    await expect(repository.search('findable')).resolves.toHaveLength(0);
    await expect(repository.tags()).resolves.toEqual([]);
  });
});

describe('backlinks', () => {
  /** Captures `content` and returns the stored entry's id. */
  const captureAndIdentify = async (
    repository: ReturnType<typeof createJournalRepository>,
    content: string,
  ): Promise<string> => {
    await repository.capture(content);
    const entries = await repository.readEntries(await repository.listBuckets());
    const match = entries.find((ref) => ref.entry.content === content);
    if (match === undefined) {
      throw new Error(`Fixture entry was not captured: ${content}`);
    }
    return match.entry.id;
  };

  it('reports nothing when no entry references another', async () => {
    const { repository } = harness();
    await repository.capture('standalone');

    await expect(repository.backlinkCounts()).resolves.toEqual(new Map());
  });

  it('counts the entries that reference a target', async () => {
    const { repository } = harness();
    const targetId = await captureAndIdentify(repository, 'the original thought');
    await repository.capture(`as noted in orgdown://journal/${targetId}`);
    await repository.capture(`see [[orgdown://journal/${targetId}][that note]]`);

    const counts = await repository.backlinkCounts();

    expect(counts.get(documentId('journal', targetId))).toBe(2);
  });

  it('counts a reference written from a note', async () => {
    const { repository, storage } = harness();
    const targetId = await captureAndIdentify(repository, 'the original thought');
    // This is exactly what "promote to note" writes, and what the promote flow
    // promises will show up as a backlink on the entry.
    await storage.writeText(
      'notes/interval-repetition.org',
      `#+TITLE: Interval repetition\n\nsee orgdown://journal/${targetId}\n`,
    );

    const counts = await repository.backlinkCounts();

    expect(counts.get(documentId('journal', targetId))).toBe(1);

    // And the note is addressable as a document itself: an entry pointing at it
    // counts in the note's own namespace.
    await repository.capture('see orgdown://note/interval-repetition');
    const withNoteTarget = await repository.backlinkCounts();
    expect(withNoteTarget.get(documentId('note', 'interval-repetition'))).toBe(1);
  });

  it('does not count an entry referencing itself', async () => {
    const { repository } = harness();
    await repository.capture('self');
    const [own] = await repository.readEntries(await repository.listBuckets());
    await repository.update(own, `referring to orgdown://journal/${own.entry.id}`);

    await expect(repository.backlinkCounts()).resolves.toEqual(new Map());
  });

  it('rebuilds the graph after a write', async () => {
    const { repository } = harness();
    const targetId = await captureAndIdentify(repository, 'target');
    await expect(repository.backlinkCounts()).resolves.toEqual(new Map());

    await repository.capture(`now referencing orgdown://journal/${targetId}`);

    // A stale cache here would make a new reference invisible until reload.
    const counts = await repository.backlinkCounts();
    expect(counts.get(documentId('journal', targetId))).toBe(1);
  });

  it('names the documents that reference a note, so a list can show them', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nbody\n');
    await repository.capture('see orgdown://note/reading');

    const sources = await repository.backlinksFor('note', 'reading');

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      kind: 'journal',
      label: 'see orgdown://note/reading',
      day: '2026-09-07',
    });
  });

  it('names a note that quotes an entry', async () => {
    const { repository, storage } = harness();
    const targetId = await captureAndIdentify(repository, 'the original thought');
    await storage.writeText(
      'notes/reading.org',
      `#+TITLE: Reading notes\n\nsee orgdown://journal/${targetId}\n`,
    );

    await expect(repository.backlinksFor('journal', targetId)).resolves.toEqual([
      {
        kind: 'note',
        id: 'reading',
        label: 'Reading notes',
        day: '',
        /*
         * A note's searchable text is its body, but citation coordinates are
         * those of the complete file. The editor keeps `#+TITLE:` on line zero,
         * so the same sentence lives on line two here (`ADR-0060`, `ADR-0330`).
         */
        line: 2,
        context: `see orgdown://journal/${targetId}`,
      },
    ]);
  });

  it('names a note that an Emacs-written link points at', async () => {
    /*
     * `ADR-0151`: a vault somebody wrote in Emacs says `[[间隔重复]]`, and the
     * graph has to read that the way it reads our own spelling — otherwise a
     * note linked only that way has no backlinks at all.
     */
    const { repository, storage } = harness();
    await storage.writeText('notes/间隔重复.org', '#+TITLE: 间隔重复\n\nbody\n');
    await repository.capture('见 [[间隔重复]]');

    const sources = await repository.backlinksFor('note', '间隔重复');

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      kind: 'journal',
      label: '见 [[间隔重复]]',
    });
  });

  it('names a note by its title when the file is called something else', async () => {
    /*
     * `F-OE-009` AC-OE-009.1 (`ADR-0153`): a vault written elsewhere links by
     * title, and the file it lands in may be named anything. The graph has to
     * follow the note that *answers* to the name, or the backlink lands on nobody
     * while the reading surface resolves correctly.
     */
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/notes-about-reading.org',
      '#+TITLE: Reading notes\n\nbody\n',
    );
    await repository.capture('见 [[Reading notes]] 里的说法');

    const sources = await repository.backlinksFor('note', 'notes-about-reading');

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ kind: 'journal', label: '见 [[Reading notes]] 里的说法' });
    // And pointing at the address the file does not have finds nothing: the name
    // belongs to the note that claims it, not to the address it would have got.
    await expect(repository.backlinksFor('note', 'reading-notes')).resolves.toEqual([]);
  });

  it('leaves a name to the block of the document that took it', async () => {
    // `ADR-0018`: the entry's own `#+NAME:` block owns the name, so the entry
    // does not also point at a note called that.
    const { repository, storage } = harness();
    await storage.writeText('notes/间隔重复.org', '#+TITLE: 间隔重复\n\nbody\n');
    await repository.capture(['#+NAME: 间隔重复', '| 表 |', '', '见 [[间隔重复]]'].join('\n'));

    await expect(repository.backlinksFor('note', '间隔重复')).resolves.toEqual([]);
  });

  it('says where a document points at another one, not only that it does', async () => {
    const { repository, storage } = harness();
    const targetId = await captureAndIdentify(repository, 'the original thought');
    /*
     * The first place it happens, and the sentence as written: a document that
     * points here twice is still one backlink, and the reader is deciding
     * whether to follow it (`ADR-0061`).
     */
    await storage.writeText(
      'notes/reading.org',
      `#+TITLE: Reading notes\n\nnothing yet\n\nas noted in orgdown://journal/${targetId}\nand again orgdown://journal/${targetId}\n`,
    );

    const [source] = await repository.backlinksFor('journal', targetId);

    expect(source?.line).toBe(4);
    expect(source?.context).toBe(`as noted in orgdown://journal/${targetId}`);
  });

  it('lists what a document points at, in the order it says so', async () => {
    const { repository, storage } = harness();
    const targetId = await captureAndIdentify(repository, 'the original thought');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nbody\n');
    const sourceId = await captureAndIdentify(
      repository,
      `a [[orgdown://note/reading][note]] about orgdown://journal/${targetId}`,
    );

    const source = `a [[orgdown://note/reading][note]] about orgdown://journal/${targetId}`;
    await expect(repository.referencesFrom('journal', sourceId)).resolves.toEqual([
      {
        kind: 'note',
        id: 'reading',
        label: 'Reading notes',
        day: '',
        line: 0,
        context: source,
      },
      {
        kind: 'journal',
        id: targetId,
        label: 'the original thought',
        day: '2026-09-07',
        line: 0,
        context: source,
      },
    ]);
  });

  it('keeps a dangling reference visible', async () => {
    const { repository } = harness();
    await repository.capture('see orgdown://note/never-written');
    const [source] = await repository.readEntries(await repository.listBuckets());

    await expect(repository.referencesFrom('journal', source.entry.id)).resolves.toEqual([
      {
        kind: 'note',
        id: 'never-written',
        label: 'never-written',
        day: '',
        line: 0,
        context: 'see orgdown://note/never-written',
      },
    ]);
  });

  it('names the section a reference points into (`F-OE-009`)', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\n* Summary\nprose\n* Detail\nmore\n',
    );
    const sourceId = await captureAndIdentify(
      repository,
      'see [[orgdown://note/reading#detail][Reading notes › Detail]]',
    );

    // The row reads as "that note, that bit of it": the note is where the link
    // lands, and the heading is what the writer meant.
    await expect(repository.referencesFrom('journal', sourceId)).resolves.toEqual([
      {
        kind: 'note',
        id: 'reading',
        label: 'Reading notes › Detail',
        day: '',
        line: 0,
        context: 'see [[orgdown://note/reading#detail][Reading notes › Detail]]',
      },
    ]);
  });

  it('falls back to the note when the section is gone', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\n* Summary\nprose\n');
    const sourceId = await captureAndIdentify(
      repository,
      'see orgdown://note/reading#deleted-long-ago',
    );

    // A renamed heading is not a broken link: the note is still there, and that
    // is where the reader is sent.
    await expect(repository.referencesFrom('journal', sourceId)).resolves.toEqual([
      {
        kind: 'note',
        id: 'reading',
        label: 'Reading notes',
        day: '',
        line: 0,
        context: 'see orgdown://note/reading#deleted-long-ago',
      },
    ]);
  });

  it('finds the referencing entries through search', async () => {
    const { repository } = harness();
    const targetId = await captureAndIdentify(repository, 'target');
    await repository.capture(`quoted orgdown://journal/${targetId}`);

    const hits = await repository.search(`orgdown://journal/${targetId}`);

    expect(hits.map((ref) => ref.entry.content)).toEqual([
      `quoted orgdown://journal/${targetId}`,
    ]);
  });
});

describe('reading one document', () => {
  it('reads a note by slug and an entry by the id a reference uses', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nthe body\n');
    const captured = await repository.capture('买燕麦奶');

    // A note's text is its body: `#+TITLE:` is metadata, and a preview made of
    // metadata explains nothing.
    await expect(repository.documentById('note', 'reading')).resolves.toEqual({
      kind: 'note',
      id: 'reading',
      label: 'Reading notes',
      day: '',
      text: 'the body',
    });

    // An entry's label is its first line, and its day is how it is found.
    const entry = await repository.documentById('journal', captured?.id ?? '');
    expect(entry?.kind).toBe('journal');
    expect(entry?.label).toBe('买燕麦奶');
    expect(entry?.day).toBe('2026-09-07');
    expect(entry?.text).toContain('买燕麦奶');
  });

  it('answers nothing for a name that nothing has', async () => {
    // A reference to a file somebody deleted is a stale link, not an error.
    const { repository } = harness();
    await expect(repository.documentById('note', 'deleted')).resolves.toBeNull();
    await expect(repository.documentById('journal', 'no-such-entry')).resolves.toBeNull();
  });
});

describe('the workspace index', () => {
  it('hands the notes their other names, for the link resolver', async () => {
    /*
     * `ADR-0196`: the resolver asks the snapshot which notes answer to a name,
     * and an alias is one of those answers. It arrives with the title rather than
     * from a second read — a link is resolved on every render.
     */
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/间隔重复.org',
      '#+TITLE: 间隔重复\n#+ALIASES: SR, spaced repetition\n\n正文\n',
    );

    await expect(repository.noteIdentities()).resolves.toEqual([
      {
        slug: '间隔重复',
        title: '间隔重复',
        subtitle: null,
        aliases: ['SR', 'spaced repetition'],
      },
    ]);
  });

  it('describes each document by what it is called and how it opens', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\nthe body, which is what a snippet shows\n',
    );
    const captured = await repository.capture('买燕麦奶');

    const index = await repository.indexDocuments();

    const note = index.find((entry) => entry.kind === 'note');
    expect(note).toEqual({
      kind: 'note',
      id: 'reading',
      title: 'Reading notes',
      // A note's text is its body: the title would say nothing the title does
      // not already say (`ADR-0061`).
      snippet: 'the body, which is what a snippet shows',
    });
    expect(index.some((entry) => entry.id === captured?.id && entry.kind === 'journal')).toBe(true);
  });

  it('collapses whitespace and cuts a long opening', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/reading.org',
      `#+TITLE: Reading notes\n\n${'字'.repeat(400)}\n\nmore\n`,
    );

    const [note] = await repository.indexDocuments();

    expect(note?.snippet.endsWith('…')).toBe(true);
    expect(note?.snippet.length).toBeLessThanOrEqual(201);
    expect(note?.snippet.includes('\n')).toBe(false);
  });

  it('reads the part of a large workspace that fits in a prompt', async () => {
    const { repository, storage } = harness();
    for (let index = 0; index < 5; index += 1) {
      await storage.writeText(
        `notes/note-${index}.org`,
        `#+TITLE: Note ${index}\n\nbody ${index}\n`,
      );
    }

    /*
     * A workspace larger than the limit is answered from the part that fits —
     * and the caller says how much it read, rather than letting the user believe
     * the whole thing was considered (`F-IA-003`).
     */
    await expect(repository.indexDocuments({ limit: 3 })).resolves.toHaveLength(3);
  });

  /**
   * A workspace bigger than the prompt budget, with the notes deliberately
   * written first so they are the *oldest* thing in it.
   *
   * @returns The repository, and the ids of one old entry and one note.
   */
  const largeWorkspace = async (): Promise<{
    readonly repository: Harness['repository'];
    readonly oldEntryId: string;
    readonly noteKey: string;
  }> => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\n书里那句话的出处，还有别的一堆想法\n',
    );
    const first = await repository.capture('最早写下的一条');
    for (let index = 1; index < 210; index += 1) {
      await repository.capture(`第 ${index} 条日常记录`);
    }
    return {
      repository,
      oldEntryId: first?.id ?? '',
      noteKey: documentId('note', 'reading'),
    };
  };

  it('keeps the notes even when the entries alone fill the budget', async () => {
    /*
     * `ADR-0176`, and the defect it was written for: the index was the entries
     * first and the notes after them, and the cap took the front of that list —
     * so a workspace with more than the limit in entries sent **no note at all**
     * to the agent. The curated layer disappeared from the question exactly when
     * the workspace got big enough to need it.
     */
    const { repository, noteKey } = await largeWorkspace();

    const index = await repository.indexDocuments({ limit: 10 });

    expect(index.map((entry) => documentId(entry.kind, entry.id))).toContain(noteKey);
  });

  it('leads with the documents the question mentions', async () => {
    const { repository } = harness();
    await repository.capture('买菜');
    await repository.capture('间隔重复的安排');

    const index = await repository.indexDocuments({ about: '间隔重复' });

    // Relevance first, recency only as the tiebreak: the entry that names the
    // subject is what the agent should read.
    expect(index[0]?.title).toContain('间隔重复');
  });

  it('fetches a named document however far past the budget it is', async () => {
    /*
     * The sibling question (`ADR-0170`'s re-resolution): a remembered answer
     * names documents, and resolving those names through a capped index dropped
     * a row for a reason that had nothing to do with the question.
     */
    const { repository, oldEntryId, noteKey } = await largeWorkspace();

    const found = await repository.documentsByKeys([
      noteKey,
      documentId('journal', oldEntryId),
      documentId('note', '没有这一篇'),
    ]);

    expect(found.map((entry) => documentId(entry.kind, entry.id))).toEqual([
      noteKey,
      documentId('journal', oldEntryId),
    ]);
  });
});

describe('unlinked mentions', () => {
  /** A workspace with one note about interval repetition and nothing linked. */
  const withNote = async (noteBody: string) => {
    const harnessed = harness();
    await harnessed.storage.writeText(
      'notes/interval-repetition.org',
      `#+TITLE: 间隔重复\n\n${noteBody}\n`,
    );
    return harnessed;
  };

  it('finds the entries that talk about a note without linking to it', async () => {
    const { repository } = await withNote('about spacing');
    await repository.capture('读了一篇关于间隔重复的文章');
    await repository.capture('今天没什么');

    const mentions = await repository.mentionSourcesFor('interval-repetition', '间隔重复');

    // The note itself is not a mention of itself, and the second entry says
    // nothing about it.
    expect(mentions).toHaveLength(1);
    expect(mentions[0]?.line).toBe('读了一篇关于间隔重复的文章');
    expect(mentions[0]?.kind).toBe('journal');
  });

  it('leaves out a document that already links to the note', async () => {
    const { repository } = await withNote('about spacing');
    await repository.capture(
      '间隔重复比临时抱佛脚更有效，见 [[orgdown://note/interval-repetition][间隔重复]]',
    );

    // The link graph already has this one; the list is for what nobody linked.
    await expect(repository.mentionSourcesFor('interval-repetition', '间隔重复')).resolves.toEqual([]);
  });

  it('finds a mention in another note, counting each document once', async () => {
    const { repository, storage } = await withNote('about spacing');
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading\n\n间隔重复一次\n间隔重复两次\n',
    );

    const mentions = await repository.mentionSourcesFor('interval-repetition', '间隔重复');

    expect(mentions).toHaveLength(1);
    expect(mentions[0]).toMatchObject({ kind: 'note', id: 'reading', lineIndex: 0 });
  });

  it('turns a mention into a link, in the entry it was found in', async () => {
    const { repository, storage } = await withNote('about spacing');
    await repository.capture('读了一篇关于间隔重复的文章');
    const [mention] = await repository.mentionSourcesFor('interval-repetition', '间隔重复');
    if (mention === undefined) {
      throw new Error('Fixture must produce a mention.');
    }

    await expect(
      repository.linkMention(mention, 'orgdown://note/interval-repetition'),
    ).resolves.toBe(true);

    // Only the phrase gained markup; the sentence is otherwise as written.
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      '读了一篇关于[[orgdown://note/interval-repetition][间隔重复]]的文章',
    );
    // And the mention is gone, because it is a link now.
    await expect(repository.mentionSourcesFor('interval-repetition', '间隔重复')).resolves.toEqual([]);
  });

  it('links a mention inside another note, through the note file', async () => {
    const { repository, storage } = await withNote('about spacing');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading\n\n关于间隔重复的想法\n');
    const [mention] = await repository.mentionSourcesFor('interval-repetition', '间隔重复');
    if (mention === undefined) {
      throw new Error('Fixture must produce a mention.');
    }

    await repository.linkMention(mention, 'orgdown://note/interval-repetition');

    await expect(storage.readText('notes/reading.org')).resolves.toBe(
      '#+TITLE: Reading\n\n关于[[orgdown://note/interval-repetition][间隔重复]]的想法\n',
    );
  });

  it('refuses to link a mention whose text has moved on', async () => {
    const { repository, storage } = await withNote('about spacing');
    await repository.capture('关于间隔重复');
    const [mention] = await repository.mentionSourcesFor('interval-repetition', '间隔重复');
    if (mention === undefined) {
      throw new Error('Fixture must produce a mention.');
    }

    // The entry is edited between listing the mention and acting on it. Splicing
    // by the old range would rewrite whatever is there now.
    const entries = await repository.readEntries(await repository.listBuckets());
    const ref = entries[0];
    if (ref === undefined) {
      throw new Error('Fixture must contain an entry.');
    }
    await repository.update(ref, '完全换了一句话');

    await expect(
      repository.linkMention(mention, 'orgdown://note/interval-repetition'),
    ).resolves.toBe(false);
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain('完全换了一句话');
  });
});

describe('tasks', () => {
  it('gathers checkbox items from every bucket', async () => {
    const { repository, setNow } = harness();
    setNow(at(2026, 9, 7, 9, 0));
    await repository.capture('shopping\n- [ ] oat milk\n- [X] coffee');
    setNow(at(2026, 9, 9, 9, 0));
    await repository.capture('- [ ] ship the release');

    const tasks = await repository.tasks();

    expect(tasks.open.map((item) => item.task.text)).toEqual(['ship the release', 'oat milk']);
    expect(tasks.done.map((item) => item.task.text)).toEqual(['coffee']);
    expect(tasks.total).toBe(3);
  });

  it('returns the source each task came from, so it can be toggled in place', async () => {
    const { repository, storage } = harness();
    await repository.capture('- [ ] buy milk');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\n- [ ] finish the book\n');

    const tasks = await repository.tasks();

    // The line index addresses the checkbox inside the body the view sees, and
    // the source says which kind of document holds it.
    expect(tasks.open.map((item) => [item.kind, item.id, item.task.lineIndex])).toEqual([
      ['journal', expect.any(String) as unknown as string, 0],
      ['note', 'reading', 0],
    ]);
    expect(tasks.open.map((item) => item.label)).toEqual(['- [ ] buy milk', 'Reading notes']);
  });

  it('reports nothing when the journal has no checkboxes', async () => {
    const { repository } = harness();
    await repository.capture('just a note');

    await expect(repository.tasks()).resolves.toEqual({ open: [], done: [], total: 0 });
  });

  it('rebuilds after a toggle so the list follows the text', async () => {
    const { repository } = harness();
    await repository.capture('- [ ] buy milk');

    const buckets = await repository.listBuckets();
    const [ref] = await repository.readEntries(buckets);
    await repository.update(
      ref,
      // Same call the journal's checkbox makes, so undo covers it too.
      '- [X] buy milk',
    );

    const after = await repository.tasks();
    expect(after.open).toHaveLength(0);
    expect(after.done.map((item) => item.task.text)).toEqual(['buy milk']);
  });
});

describe('planning dates', () => {
  it('writes an entry\u2019s dates above its drawer, where Org reads them', async () => {
    const { repository, storage } = harness();
    await repository.capture('- [ ] write the report');
    const [ref] = await repository.readEntries(await repository.listBuckets());

    await repository.updatePlanning(ref!, 'DEADLINE: <2026-09-21 Mon>');

    const text = (await storage.readText(ref!.bucket.path)) ?? '';
    expect(text).toContain('  DEADLINE: <2026-09-21 Mon>');
    // Above the properties drawer, because that is the line Org reads.
    expect(text.indexOf('DEADLINE')).toBeLessThan(text.indexOf(':PROPERTIES:'));
  });

  it('hands an entry\u2019s dates to the tasks written in it', async () => {
    const { repository } = harness();
    await repository.capture('- [ ] write the report');
    const [ref] = await repository.readEntries(await repository.listBuckets());
    await repository.updatePlanning(
      ref!,
      'SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>',
    );

    /*
     * Without this, a date set from the task list would be written into the file
     * and then be invisible to the list that wrote it: an entry's planning line
     * is outside the content the tasks are read from.
     */
    const tasks = await repository.tasks();
    expect(tasks.open[0]?.task.scheduled?.day).toBe('2026-09-18');
    expect(tasks.open[0]?.task.deadline?.day).toBe('2026-09-21');

    // And the entry itself keeps its content exactly as it was.
    const [after] = await repository.readEntries(await repository.listBuckets());
    expect(after?.entry.content).toBe('- [ ] write the report');
  });

  it('sees a planning line Emacs wrote, and keeps it through an edit', async () => {
    const { repository, storage } = harness();
    const bucket = 'journal/2026/2026-09-07.org';
    await storage.writeText(
      bucket,
      [
        '#+TITLE: 2026-09-07',
        '',
        '* 2026-09-07 Monday',
        '** 09:15 交报告',
        '  DEADLINE: <2026-09-21 Mon>',
        '  :PROPERTIES:',
        '  :ID: entry-1',
        '  :CREATED: 2026-09-07T01:15:00.000Z',
        '  :UPDATED: 2026-09-07T01:15:00.000Z',
        '  :END:',
        '  - [ ] 收齐数字',
        '',
      ].join('\n'),
    );

    const tasks = await repository.tasks();
    expect(tasks.open[0]?.task.deadline?.day).toBe('2026-09-21');

    // An ordinary edit of the entry does not delete the date.
    const [ref] = await repository.readEntries(await repository.listBuckets());
    await repository.update(ref!, '- [x] 收齐数字');
    await expect(storage.readText(bucket)).resolves.toContain('DEADLINE: <2026-09-21 Mon>');
  });
});

describe('clocks', () => {
  it('finds the running clock out of the files it was written into', async () => {
    const { repository } = harness();
    await repository.capture('- [ ] write the report');

    const buckets = await repository.listBuckets();
    const [ref] = await repository.readEntries(buckets);
    await repository.update(
      ref,
      clockIn(ref!.entry.content, 0, new Date(2026, 8, 14, 9, 30)),
    );

    const running = await repository.runningClock();

    expect(running?.kind).toBe('journal');
    expect(running?.task.text).toBe('write the report');
    expect(running?.clock.running).toBe(true);
    expect(running?.clock.start).toBe('2026-09-14 Mon 09:30');
  });

  it('answers with nothing once the clock is stopped', async () => {
    const { repository } = harness();
    await repository.capture('- [ ] write the report');
    const [ref] = await repository.readEntries(await repository.listBuckets());
    const started = clockIn(ref!.entry.content, 0, new Date(2026, 8, 14, 9, 30));
    await repository.update(ref, started);

    await repository.update(ref, clockOut(started, 0, new Date(2026, 8, 14, 10, 45)));

    await expect(repository.runningClock()).resolves.toBeNull();
  });

  it('counts the minutes recorded against a task, and only that task', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/plan.org',
      [
        '#+TITLE: Plan',
        '',
        '* TODO Write the report',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15',
        '  :END:',
        '  - [ ] collect the numbers',
        '    :LOGBOOK:',
        '    CLOCK: [2026-09-13 Sun 09:00]--[2026-09-13 Sun 09:20] => 0:20',
        '    :END:',
        '',
        'A paragraph, so the heading does not own what follows it.',
      ].join('\n'),
    );

    const totals = await repository.clockTotals();

    /*
     * The heading's total includes its step's twenty minutes — a step is part of
     * the task, which is why the list shows it as progress rather than as another
     * task. Line indices count from the body, which is what the task list sees.
     */
    expect(totals.get(taskClockKey('note', 'plan', 0))).toBe(95);
    expect(totals.get(taskClockKey('note', 'plan', 4))).toBe(20);
    expect(totals.size).toBe(2);
  });

  it('adds a headline\'s sub-headlines for its CLOCKSUM', async () => {
    /*
     * A child heading is a task of its own (`tasks.ts`), so the parent's own
     * total is not "how long did this workstream take" — Org answers that with
     * the subtree sum, and until now nothing asked for it (`ADR-0189`).
     */
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/plan.org',
      [
        '#+TITLE: Plan',
        '',
        '* TODO 调研',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:30] => 0:30',
        '  :END:',
        '** TODO 读论文',
        '   :LOGBOOK:',
        '   CLOCK: [2026-09-14 Mon 10:00]--[2026-09-14 Mon 11:00] => 1:00',
        '   :END:',
        /*
         * No keyword: it is not a task this list shows, and its hour still
         * belongs to the parent's subtree, because a subtree is a tree.
         */
        '** 写提纲',
        '   :LOGBOOK:',
        '   CLOCK: [2026-09-14 Mon 11:00]--[2026-09-14 Mon 11:15] => 0:15',
        '   :END:',
      ].join('\n'),
    );

    const own = await repository.clockTotals();
    const subtrees = await repository.clockSubtreeTotals();
    const parent = taskClockKey('note', 'plan', 0);
    const firstChild = taskClockKey('note', 'plan', 4);

    expect(own.get(parent)).toBe(30);
    expect(subtrees.get(parent)).toBe(105);
    expect(subtrees.get(firstChild)).toBe(60);
    // The relation the surfaces rely on: the subtree includes the row's own time.
    expect(subtrees.get(parent)).toBeGreaterThan(own.get(parent) ?? 0);
  });

  it('keeps the subtree inside one document', async () => {
    // Two files that talk about the same project are two trees, not one.
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/one.org',
      [
        '#+TITLE: One',
        '',
        '* TODO 父',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:30] => 0:30',
        '  :END:',
      ].join('\n'),
    );
    await storage.writeText(
      'notes/two.org',
      [
        '#+TITLE: Two',
        '',
        '* TODO 另一篇里的子任务',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 10:00]--[2026-09-14 Mon 11:00] => 1:00',
        '  :END:',
      ].join('\n'),
    );

    const subtrees = await repository.clockSubtreeTotals();

    expect(subtrees.get(taskClockKey('note', 'one', 0))).toBe(30);
    expect(subtrees.get(taskClockKey('note', 'two', 0))).toBe(60);
  });

  it('counts a running clock up to now, and stores nothing', async () => {
    const { repository } = harness();
    await repository.capture('- [ ] write the report');
    const [ref] = await repository.readEntries(await repository.listBuckets());
    await repository.update(ref, clockIn(ref!.entry.content, 0, new Date(2026, 8, 14, 9, 30)));

    const totals = await repository.clockTotals({ now: new Date(2026, 8, 14, 10, 0) });

    expect(totals.get(taskClockKey('journal', ref!.entry.id, 0))).toBe(30);
    // Nothing was written for the running clock: the number came from the file
    // plus the clock the reader passed in.
    await expect(
      repository.clockTotals({ now: new Date(2026, 8, 14, 10, 0) }),
    ).resolves.toEqual(totals);
  });

  it('reads the intervals of a month, with the task each was recorded against', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/plan.org',
      [
        '#+TITLE: Plan',
        '',
        '* TODO Write the report',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15',
        '  CLOCK: [2026-08-31 Mon 09:00]--[2026-08-31 Mon 09:30] => 0:30',
        '  :END:',
      ].join('\n'),
    );

    const september = await repository.clockRecords({ from: '2026-09-01', to: '2026-10-01' });

    /* The half-open range is how a month is asked for: August is out, and the
       interval names the task it belonged to. */
    expect(september).toHaveLength(1);
    expect(september[0]?.text).toBe('Write the report');
    expect(september[0]?.label).toBe('Plan');
    expect(september[0]?.kind).toBe('note');
    expect(september[0]?.minutes).toBe(75);
    expect(september[0]?.startedAt.getTime()).toBe(new Date(2026, 8, 14, 9, 30).getTime());

    await expect(
      repository.clockRecords({ from: '2026-08-01', to: '2026-09-01' }),
    ).resolves.toHaveLength(1);
  });

  it('files an interval under the day it started, and keeps a clock with no task', async () => {
    const { repository } = harness();
    await repository.capture(
      [
        'A heading that is not a task',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 23:30]--[2026-09-15 Tue 00:45] => 1:15',
        '  :END:',
      ].join('\n'),
    );

    const records = await repository.clockRecords({ from: '2026-09-14', to: '2026-09-15' });

    // Filed on the 14th, where it began, even though it ended on the 15th; and
    // a record that belongs to no task still says which document it is in.
    expect(records).toHaveLength(1);
    expect(records[0]?.text).toBe('A heading that is not a task');
    expect(records[0]?.minutes).toBe(75);
  });

  it('reads an appointment out of the text, under the heading it was written in', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/week.org',
      [
        '#+TITLE: Week',
        '',
        '* Monday',
        '  <2026-09-14 Mon 09:30-10:30> standup',
        '  <2026-09-14 Mon 14:00>',
        '  <2026-09-15 Tue> a day with no hour',
        '',
        '* A task with dates',
        '  SCHEDULED: <2026-09-14 Mon 14:00>',
      ].join('\n'),
    );
    await repository.capture('* TODO write the report\n  :LOGBOOK:\n  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:00] => 0:30\n  :END:');

    const stamps = await repository.calendarStamps({ from: '2026-09-14', to: '2026-09-15' });

    /*
     * Only the stamp that names an hour is an appointment: a day-only one is not
     * an event the calendar can place, a planning line's stamp is the task's own
     * date, and a clock line's stamps are the interval that is already drawn.
     */
    expect(stamps).toHaveLength(2);
    // Named by what the user wrote after the timestamp; the heading above it is
    // the fallback for a stamp that has nothing of its own.
    expect(stamps.map((stamp) => stamp.title)).toEqual(['standup', 'Monday']);
    expect(stamps[0]?.startMinutes).toBe(9 * 60 + 30);
    expect(stamps[0]?.endMinutes).toBe(10 * 60 + 30);
    expect(stamps[1]?.endMinutes).toBeNull();
    expect(stamps[0]?.label).toBe('Week');
  });
});

describe('where the recorded time went, by tag', () => {
  it('adds a document’s minutes to every tag it carries', async () => {
    /*
     * `ADR-0184`: a clock is filed under a task in a document, and the document
     * carries the tags the user gave it. An hour on a note filed under two tags
     * counts under both — dividing it is arithmetic nobody asked for — which is
     * why the rows do not add up to the total and why the surface says so.
     */
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/tech.org',
      [
        '#+TITLE: Tech',
        '',
        '* TODO 读资料',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00] => 1:00',
        '  :END:',
        '#技术 #方法',
      ].join('\n'),
    );
    await repository.capture(
      ['* TODO 清空收件箱', '  :LOGBOOK:', '  CLOCK: [2026-09-14 Mon 14:00]--[2026-09-14 Mon 14:30] => 0:30', '  :END:'].join('\n'),
    );
    // Outside the range: the report answers about the days it was asked about.
    await storage.writeText(
      'notes/old.org',
      [
        '#+TITLE: Old',
        '',
        '* TODO 去年的事',
        '  :LOGBOOK:',
        '  CLOCK: [2025-09-14 Sun 09:00]--[2025-09-14 Sun 12:00] => 3:00',
        '  :END:',
        '#技术',
      ].join('\n'),
    );

    const rows = await repository.clockByTag({ from: '2026-09-01', to: '2026-10-01' });

    expect(rows).toEqual([
      { tag: '技术', minutes: 60, documents: 1 },
      { tag: '方法', minutes: 60, documents: 1 },
      // Time whose document carries no tag is a row of its own, not a hole.
      { tag: '未打标签', minutes: 30, documents: 1 },
    ]);
  });
});

describe('re-filing a recorded interval under another task', () => {
  /** A note whose first heading is a task with one recorded interval. */
  const HOUR = '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15';
  const withClock = (title: string, task: string) =>
    [`#+TITLE: ${title}`, '', `* TODO ${task}`, '  :LOGBOOK:', HOUR, '  :END:', ''].join('\n');
  const withoutClock = (title: string, task: string) =>
    [`#+TITLE: ${title}`, '', `* TODO ${task}`, ''].join('\n');

  /** A note's body, and the intervals recorded under one of its tasks. */
  const intervalsIn = async (
    storage: { readText: (path: string) => Promise<string | null> },
    path: string,
    taskLine: number,
  ) => {
    const file = (await storage.readText(path)) ?? '';
    return taskClockIntervals(parseNoteFile(path, file)?.body ?? '', taskLine);
  };

  it('takes the line out of one document and puts it in another, as one step', async () => {
    /*
     * `ADR-0182`: the mistake a clock makes is being started on the wrong thing,
     * and the two writes that fix it are one action — undoing half of it would
     * leave a recorded hour belonging to nothing.
     */
    const { repository, storage } = harness();
    await storage.writeText('notes/review.org', withClock('周回顾', '每周复盘'));
    await storage.writeText('notes/research.org', withoutClock('技术调研', '读资料'));

    expect(
      await intervalsIn(storage, 'notes/review.org', 0),
    ).toHaveLength(1);

    const moved = await repository.moveClock(
      { kind: 'note', id: 'review', taskLine: 0 },
      { kind: 'note', id: 'research', taskLine: 0 },
      // The clock line's index is in the note's *body*: the title above it is
      // the file's, not the editor's.
      2,
    );

    expect(moved).toBe(true);
    const movedInterval = (await intervalsIn(storage, 'notes/research.org', 0))[0];
    expect(movedInterval?.startedAt).toEqual(new Date(2026, 8, 14, 9, 30));
    expect(movedInterval?.endedAt).toEqual(new Date(2026, 8, 14, 10, 45));
    expect(await intervalsIn(storage, 'notes/review.org', 0)).toHaveLength(0);
    const review = await storage.readText('notes/review.org');
    // The emptied drawer is gone rather than left behind (`discardClock`).
    expect(review).not.toContain(':LOGBOOK:');

    await repository.undo();
    expect(await intervalsIn(storage, 'notes/review.org', 0)).toHaveLength(1);
    expect(await intervalsIn(storage, 'notes/research.org', 0)).toHaveLength(0);
  });

  it('moves between a note and a journal entry', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/plan.org', withoutClock('Plan', '写提案'));
    await repository.capture(
      ['* TODO 读资料', '  :LOGBOOK:', HOUR, '  :END:'].join('\n'),
    );
    const [captured] = await repository.readEntries(await repository.listBuckets());
    if (captured === undefined) {
      throw new Error('the fixture entry was not captured');
    }

    const moved = await repository.moveClock(
      { kind: 'journal', id: captured.entry.id, taskLine: 0 },
      { kind: 'note', id: 'plan', taskLine: 0 },
      2,
    );

    expect(moved).toBe(true);
    expect(await intervalsIn(storage, 'notes/plan.org', 0)).toHaveLength(1);
    const [after] = await repository.readEntries(await repository.listBuckets());
    expect(after?.entry.content).not.toContain('CLOCK:');
  });

  it('writes one document once when both tasks live in it', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/day.org',
      [
        '#+TITLE: Day',
        '',
        '* TODO 上午的事',
        '  :LOGBOOK:',
        HOUR,
        '  :END:',
        '',
        '* TODO 下午的事',
        '',
      ].join('\n'),
    );

    const moved = await repository.moveClock(
      { kind: 'note', id: 'day', taskLine: 0 },
      // The second heading, after the drawer and the blank line between them.
      { kind: 'note', id: 'day', taskLine: 5 },
      2,
    );

    expect(moved).toBe(true);
    // It is filed under the second heading and no longer under the first.
    expect(await intervalsIn(storage, 'notes/day.org', 0)).toHaveLength(0);
    const body = parseNoteFile('notes/day.org', (await storage.readText('notes/day.org')) ?? '')
      ?.body ?? '';
    // Found by what it says: the removal above moved this heading's line.
    const second = body.split('\n').findIndex((line) => line === '* TODO 下午的事');
    expect(taskClockIntervals(body, second)).toHaveLength(1);
  });

  it('refuses what it cannot file, rather than writing something odd', async () => {
    const { repository, storage } = harness();
    // A running clock: it has no end, so it is not a record to file elsewhere.
    await storage.writeText(
      'notes/running.org',
      ['#+TITLE: Running', '', '* TODO 计时中的事', '  :LOGBOOK:', '  CLOCK: [2026-09-14 Mon 09:30]', '  :END:', ''].join('\n'),
    );
    await storage.writeText('notes/target.org', withoutClock('Target', '另一件事'));
    const target = { kind: 'note', id: 'target', taskLine: 0 } as const;

    await expect(
      repository.moveClock({ kind: 'note', id: 'running', taskLine: 0 }, target, 2),
    ).resolves.toBe(false);
    // A line that is not a heading in the target: the picker's list was read a
    // moment ago, and an hour filed under prose is a write nobody can explain.
    await expect(
      repository.moveClock({ kind: 'note', id: 'target', taskLine: 0 }, target, 2),
    ).resolves.toBe(false);
    // The same task is not a move.
    await expect(
      repository.moveClock({ kind: 'note', id: 'running', taskLine: 0 }, { kind: 'note', id: 'running', taskLine: 0 }, 2),
    ).resolves.toBe(false);
    expect(await storage.readText('notes/target.org')).not.toContain('CLOCK:');
  });
});

describe('renaming a tag', () => {
  /**
   * A workspace with the tag in a note, and a history the test can drive.
   *
   * The rename is a batch write, so the history is what the test has to look at
   * as much as the files.
   */
  const workspaceWith = (files: Record<string, string>) => {
    const storage = createMemoryStorage(files);
    const history = createUndoStack();
    return {
      repository: createJournalRepository(storage, 'weekly', {
        now: () => at(2026, 9, 7),
        history,
      }),
      storage,
      history,
    };
  };

  const withTag = () =>
    workspaceWith({ 'notes/projects.org': '#+TITLE: Projects\n\n#工作/项目A 的文稿\n' });

  it('rewrites every file that carries it, and nothing else', async () => {
    const { repository, storage } = withTag();
    await repository.capture('今天在推 #工作/项目A');
    await repository.capture('这条无关 #家务');

    const changed = await repository.renameTag('工作', '职业');

    // A journal bucket and a note: the tag is a word in the files, so renaming
    // it is a write to each of them.
    expect(changed).toHaveLength(2);
    await expect(storage.readText('notes/projects.org')).resolves.toContain('#职业/项目A');
    const bucket = await storage.readText('journal/2026/2026-09-07.org');
    expect(bucket).toContain('#职业/项目A');
    expect(bucket).toContain('#家务');
  });

  it('is one undo step, however many files it touched (`ADR-0016`)', async () => {
    const { repository, storage, history } = withTag();
    await repository.capture('今天在推 #工作/项目A');
    const before = await storage.readText('journal/2026/2026-09-07.org');

    await repository.renameTag('工作', '职业');

    const step = history.undo();
    if (step === null) {
      throw new Error('A rename must be undoable.');
    }
    // The action wrote two files; stepping back once has to undo all of it.
    expect(step.edits).toHaveLength(2);
    await applyStep(storage, step, 'before');

    await expect(storage.readText('notes/projects.org')).resolves.toContain('#工作/项目A');
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toBe(before);
  });

  it('does nothing when nothing carries the tag', async () => {
    const { repository, history } = workspaceWith({});
    await repository.capture('这条无关 #家务');
    const steps = history.depth;

    await expect(repository.renameTag('工作', '职业')).resolves.toEqual([]);

    // No writes means no step: undo should never have an action that does
    // nothing when it is stepped back to.
    expect(history.depth).toBe(steps);
  });

  it('moves several tags under one namespace as a single action', async () => {
    /*
     * Accepting a suggested hierarchy is one decision by the user (`ADR-0087`),
     * so it is one write to step back — however many tags moved.
     */
    const { repository, storage, history } = workspaceWith({
      'notes/projects.org': '#+TITLE: Projects\n\n#技术 和 #方法 都在这\n',
    });
    await repository.capture('今天在推 #技术');
    const before = await storage.readText('notes/projects.org');

    const changed = await repository.renameTags([
      { from: '技术', to: '读书/技术' },
      { from: '方法', to: '读书/方法' },
    ]);

    expect(changed).toHaveLength(2);
    await expect(storage.readText('notes/projects.org')).resolves.toContain('#读书/技术');
    await expect(storage.readText('notes/projects.org')).resolves.toContain('#读书/方法');

    const step = history.undo();
    if (step === null) {
      throw new Error('A group rename must be undoable.');
    }
    // One step, both files, both renames.
    expect(step.edits).toHaveLength(2);
    await applyStep(storage, step, 'before');
    await expect(storage.readText('notes/projects.org')).resolves.toBe(before);
  });

  it('skips a pair that would change nothing', async () => {
    const { repository, history } = withTag();
    await repository.capture('今天在推 #工作/项目A');
    const steps = history.depth;

    await expect(
      repository.renameTags([{ from: '工作', to: '工作' }, { from: '', to: '读书' }]),
    ).resolves.toEqual([]);

    expect(history.depth).toBe(steps);
  });
});

describe('activity', () => {
  it('counts entries and characters per day, oldest first', async () => {
    const { repository, setNow } = harness();
    setNow(at(2026, 9, 7, 9, 0));
    await repository.capture('第一条 #work');
    setNow(at(2026, 9, 7, 10, 0));
    await repository.capture('第二条');
    setNow(at(2026, 9, 8, 9, 0));
    await repository.capture('第二天');

    const activity = await repository.activity();

    // Two entries on one day are one row: the heatmap shades days, not notes.
    expect(activity.days).toEqual([
      // 第一条 #work (8 characters without the space) plus 第二条 (3).
      { day: '2026-09-07', entries: 2, characters: 11 },
      { day: '2026-09-08', entries: 1, characters: 3 },
    ]);
    // And the vocabulary comes back with it, from the same snapshot.
    expect(activity.tags.map((tag) => tag.name)).toEqual(['work']);
  });

  it('leaves notes out of the days a journal was written on', async () => {
    const { repository, storage } = harness();
    await repository.capture('一条日记');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading\n\nabout #reading\n');

    const activity = await repository.activity();

    // A note belongs to no day, so it adds no day to the habit the heatmap
    // draws...
    expect(activity.days).toEqual([{ day: '2026-09-07', entries: 1, characters: 4 }]);
    // ...while its tags still belong to the workspace vocabulary.
    expect(activity.tags.map((tag) => tag.name)).toEqual(['reading']);
  });
});

describe('revisit material', () => {
  it('says how each document stands, without counting anything the files cannot', async () => {
    const { repository, storage, setNow } = harness();
    setNow(at(2026, 9, 7, 9, 0));
    await repository.capture('没想明白的一件事');
    const second = await repository.capture('装修清单\n- [ ] 订窗帘\n- [x] 量尺寸');
    const named = second?.id as string;
    await storage.writeText(
      'notes/reading.org',
      ['#+TITLE: Reading', '', `关于 [[orgdown://journal/${named}]] 的一章。`, '- [ ] 回看', ''].join(
        '\n',
      ),
    );

    const material = await repository.documentMaterial();
    const note = material.find((one) => one.kind === 'note');
    const [first] = material.filter((one) => one.kind === 'journal');

    expect(note?.key).toBe('note:reading');
    expect(note?.tags).toEqual([]);
    // The note points at an entry, from the one line that says so.
    expect(note?.references).toEqual([`journal:${named}`]);
    expect(note?.openTasks).toBe(1);
    /*
     * A note has no day in the file, so the file's own time answers — and this
     * carrier was given one when the test wrote it.
     */
    expect(note?.day).toBe('2026-09-07');

    // An entry carries its own day, and the parts of its text a rule reads.
    expect(first?.day).toBe('2026-09-07');
    expect(first?.backlinks).toBe(0);
    expect(first?.snippet).toBe('没想明白的一件事');
    // The entry the note named is the one something points at.
    expect(material.find((one) => one.id === named)?.backlinks).toBe(1);
  });

  it('counts what points at a document, and what it still has to do', async () => {
    const { repository, storage } = harness();
    const captured = await repository.capture('装修清单\n- [ ] 订窗帘\n- [ ] 量尺寸\n- [x] 挑颜色');
    const id = captured?.id as string;
    await storage.writeText(
      'notes/reading.org',
      ['#+TITLE: Reading', '', `见 [[orgdown://journal/${id}]]。`, ''].join('\n'),
    );

    const material = await repository.documentMaterial();
    const entry = material.find((one) => one.kind === 'journal');

    expect(entry?.openTasks).toBe(2);
    expect(entry?.backlinks).toBe(1);
    expect(entry?.references).toEqual([]);
  });

  it('leaves a note without a file time undated rather than calling it today', async () => {
    /*
     * Seeded rather than written, so this carrier has no time for the file at
     * all — the same answer an IndexedDB record written before that carrier kept
     * times gives (`ADR-0020`). "I do not know" has to survive to the rule, or
     * an undated note would read as one written today.
     */
    const storage = createMemoryStorage({ 'notes/reading.org': '#+TITLE: Reading\n' });
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => at(2026, 9, 7),
    });

    const material = await repository.documentMaterial();

    expect(material.map((one) => one.day)).toEqual(['']);
  });
});

describe('tags', () => {
  it('writes one tag onto several documents, in one step and one file each', async () => {
    const history = createUndoStack();
    let current = at(2026, 9, 7);
    const storage = createMemoryStorage({}, () => Date.parse(current));
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => current,
      history,
    });
    const first = await repository.capture('买燕麦奶');
    current = at(2026, 9, 8);
    const second = await repository.capture('又买了豆浆\n- [ ] 记下牌子');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading\n\n一章文稿\n\n');
    const stepsBefore = history.depth;

    const changed = await repository.addTagTo(
      [
        { kind: 'journal', id: first?.id as string },
        { kind: 'journal', id: second?.id as string },
        { kind: 'note', id: 'reading' },
      ],
      '#购物',
    );

    // Two files, because both entries live in the same week's bucket.
    expect(changed).toHaveLength(2);
    const [bucketPath] = changed;
    const bucket = (await storage.readText(bucketPath as string)) ?? '';
    // An entry's first line is serialized as an Org headline, so a tag written
    // by the application joins its native trailing tag list.
    expect(bucket).toContain('买燕麦奶 :购物:');
    expect(bucket).toContain('又买了豆浆 :购物:');
    // The checkbox line and the properties drawer are untouched.
    expect(bucket).toContain('- [ ] 记下牌子');
    // A note's first line is a heading, so the tag goes at the end of the body.
    await expect(storage.readText('notes/reading.org')).resolves.toContain('一章文稿 #购物');
    // One decision, one step: see ADR-0016.
    expect(history.depth).toBe(stepsBefore + 1);
  });

  it('refuses a name that is only punctuation, and skips what is gone', async () => {
    const { repository, storage } = harness();
    const captured = await repository.capture('一条记录');

    await expect(repository.addTagTo([{ kind: 'journal', id: 'gone' }], '购物')).resolves.toEqual([]);
    await expect(
      repository.addTagTo([{ kind: 'journal', id: captured?.id as string }], '#:'),
    ).resolves.toEqual([]);
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      '一条记录\n',
    );
  });

  it('writes several tags as one decision, on the line the first one went to', async () => {
    const history = createUndoStack();
    const storage = createMemoryStorage({}, () => Date.parse(at(2026, 9, 7)));
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => at(2026, 9, 7),
      history,
    });
    const captured = await repository.capture('和客户对了一遍需求');
    const stepsBefore = history.depth;

    const changed = await repository.addTagsTo(
      [{ kind: 'journal', id: captured?.id as string }],
      ['#会议', '待跟进', '会议'],
    );

    expect(changed).toHaveLength(1);
    // One line, in the order the rule wrote them, with the repeat already gone.
    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toContain(
      '和客户对了一遍需求 :会议:待跟进:\n',
    );
    // A rule that adds two tags is still one `Cmd+Z` (`ADR-0016`, `ADR-0119`).
    expect(history.depth).toBe(stepsBefore + 1);
  });

  it('describes what a rule would touch, files included', async () => {
    /*
     * The plan the batch half of the rules is read from (`F-IA-002` AC27,
     * `ADR-0119`): which documents, what they are called, where they live — two
     * entries of one week share a bucket file, and "how many files" is the number
     * a one-line summary cannot be honest about — and the tags each already has.
     */
    const storage = createMemoryStorage({}, () => Date.parse(at(2026, 9, 7)));
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => at(2026, 9, 7),
    });
    const first = await repository.capture('和客户对了一遍需求 #会议');
    const second = await repository.capture('又聊了一次 #会议');
    await repository.addTagsTo([{ kind: 'journal', id: second?.id as string }], ['待跟进']);
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\n#会议\n');

    const matches = await repository.matchingDocuments('tag:会议');

    expect(matches).toHaveLength(3);
    // Sorted copies rather than `toSorted`: the build's lib target predates it.
    expect([...matches.map((match) => [match.kind, match.id])].sort()).toEqual(
      [
        ['journal', second?.id as string],
        ['note', 'reading'],
        ['journal', first?.id as string],
      ].sort(),
    );
    // Two entries of the same week are one file; the note is another.
    expect(new Set(matches.map((match) => match.path)).size).toBe(2);
    const already = matches.find((match) => match.id === second?.id);
    expect(already?.tags).toEqual(['会议', '待跟进']);
  });

  it('adds nothing when the tags are blank or the documents are gone', async () => {
    const history = createUndoStack();
    const storage = createMemoryStorage({}, () => Date.parse(at(2026, 9, 7)));
    const repository = createJournalRepository(storage, 'weekly', {
      now: () => at(2026, 9, 7),
      history,
    });
    await repository.capture('一条记录');
    const steps = history.depth;

    await expect(repository.addTagsTo([{ kind: 'journal', id: 'gone' }], ['甲'])).resolves.toEqual([]);
    await expect(repository.addTagsTo([], ['甲'])).resolves.toEqual([]);

    expect(history.depth).toBe(steps);
  });

  it('tells whether one document answers a query, by the box’s own rules', async () => {
    const { repository } = harness();
    await repository.capture('和客户对了一遍需求 #会议');
    const other = await repository.capture('买燕麦奶 #购物');
    const buckets = await repository.listBuckets();
    const [newest] = await repository.readEntries(buckets.slice(0, 1));
    const target = { kind: 'journal' as const, id: other?.id as string };

    // Filters, words and the same day the rest of the application reads.
    await expect(repository.matchesQuery(target, 'tag:购物')).resolves.toBe(true);
    await expect(repository.matchesQuery(target, '燕麦奶')).resolves.toBe(true);
    await expect(repository.matchesQuery(target, 'tag:购物 -豆浆')).resolves.toBe(true);
    await expect(repository.matchesQuery(target, 'tag:会议')).resolves.toBe(false);
    await expect(repository.matchesQuery(target, '')).resolves.toBe(false);
    // A document that is not there is not a match, rather than an error.
    await expect(repository.matchesQuery({ kind: 'journal', id: 'gone' }, 'tag:购物')).resolves.toBe(
      false,
    );
    expect(newest?.entry.id).toBeDefined();
  });

  it('counts how many entries carry each tag, most used first', async () => {
    const { repository } = harness();
    await repository.capture('买燕麦奶 #购物');
    await repository.capture('开会 #工作 #购物');

    const tags = await repository.tags();

    expect(tags.map((tag) => tag.name)).toEqual(['购物', '工作']);
    expect(tags[0].count).toBe(2);
    expect(tags[1].count).toBe(1);
  });

  it('reports a spelling that can be searched for', async () => {
    const { repository } = harness();
    await repository.capture('* Meeting :work:');

    const [tag] = await repository.tags();

    // The Org list form is what this entry contains, so `#work` would miss it.
    expect(tag.token).toBe(':work');
    const hits = await repository.search(tag.token);
    expect(hits).toHaveLength(1);
  });

  it('returns nothing when the journal has no tags', async () => {
    const { repository } = harness();
    await repository.capture('plain note');

    await expect(repository.tags()).resolves.toEqual([]);
  });

  it('counts the tags a note carries, not only the journal', async () => {
    const { repository, storage } = harness();
    await repository.capture('买燕麦奶 #购物');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\n关于 [[...]] #阅读\n');

    const tags = await repository.tags();

    expect(tags.map((tag) => tag.name)).toEqual(['购物', '阅读']);
    // And the vocabulary still leads back to what it counted.
    const [reading] = tags.filter((tag) => tag.name === '阅读');
    await expect(repository.searchNotes(reading.token)).resolves.toHaveLength(1);
  });
});

describe('related', () => {
  it('suggests entries sharing a tag, and says why', async () => {
    const { repository, setNow } = harness();
    setNow(at(2026, 9, 7));
    await repository.capture('项目复盘 #项目');
    setNow(at(2026, 9, 9));
    await repository.capture('项目排期 #项目');

    const related = await repository.related();
    const entries = await repository.readEntries(await repository.listBuckets());
    const schedule = entries.find((ref) => ref.entry.content === '项目排期 #项目');

    const suggestions = related.get(schedule?.entry.id ?? '');
    expect(suggestions?.[0].headline).toBe('项目复盘 #项目');
    expect(suggestions?.[0].reason).toContain('共同标签 #项目');
  });

  it('leaves an unrelated entry out', async () => {
    const { repository } = harness();
    await repository.capture('只有这条 #独有');

    // No suggestion is better than a bad one.
    await expect(repository.related()).resolves.toEqual(new Map());
  });

  it('makes a suggestion reachable by searching its id', async () => {
    const { repository } = harness();
    await repository.capture('第一条 #分享');
    await repository.capture('第二条 #分享');

    const related = await repository.related();
    const [entryId, suggestions] = [...related.entries()][0];
    expect(suggestions.length).toBeGreaterThan(0);

    // The suggestion points at one entry, and search can find exactly it.
    const hits = await repository.search(entryId);
    expect(hits.map((ref) => ref.entry.id)).toEqual([entryId]);
  });
});

describe('search', () => {
  it('finds entries across every bucket', async () => {
    const { repository, setNow } = harness();
    await repository.capture('买燕麦奶 #购物');
    setNow(at(2026, 8, 31));
    await repository.capture('读完《人月神话》');

    const matches = await repository.search('人月神话');

    expect(matches.map((ref) => ref.entry.content)).toEqual(['读完《人月神话》']);
    // The result carries the bucket it came from, so it can be edited in place.
    expect(matches[0].bucket.path).toBe('journal/2026/2026-08-31.org');
  });

  it('matches a tag token exactly as the user sees it', async () => {
    const { repository } = harness();
    await repository.capture('买燕麦奶 #购物');
    await repository.capture('开会 #工作');

    const matches = await repository.search('#购物');

    expect(matches).toHaveLength(1);
    expect(matches[0].entry.content).toContain('#购物');
  });

  it('is case-insensitive and ignores surrounding whitespace', async () => {
    const { repository } = harness();
    await repository.capture('Read the DeepSeek paper');

    await expect(repository.search('  deepseek  ')).resolves.toHaveLength(1);
  });

  it('returns nothing for an empty query', async () => {
    const { repository } = harness();
    await repository.capture('anything');

    await expect(repository.search('   ')).resolves.toEqual([]);
  });

  it('caps the number of results', async () => {
    const { repository } = harness();
    for (let index = 0; index < SEARCH_LIMIT + 5; index += 1) {
      await repository.capture(`note ${index}`);
    }

    await expect(repository.search('note')).resolves.toHaveLength(SEARCH_LIMIT);
  });
});

describe('stats', () => {
  it('counts entries, distinct days and characters', async () => {
    const { repository, storage } = harness();
    await repository.capture('买燕麦奶');
    await repository.capture('再买咖啡');
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\n关于间隔重复\n');

    const stats = await repository.stats();

    expect(stats.entries).toBe(2);
    expect(stats.days).toBe(1);
    // Whitespace is not something the user wrote.
    expect(stats.characters).toBe(
      '买燕麦奶再买咖啡'.length + '关于间隔重复'.length,
    );
  });

  it('reports an empty workspace as zero, not as an error', async () => {
    await expect(harness().repository.stats()).resolves.toEqual({
      entries: 0,
      days: 0,
      characters: 0,
    });
  });
});

describe('searchNotes', () => {
  it('finds a note by title and by body, telling the reader which', async () => {
    const { repository, storage } = harness();
    await storage.writeText(
      'notes/reading.org',
      '#+TITLE: Reading notes\n\nspaced repetition works better than cramming\n',
    );
    await storage.writeText('notes/other.org', '#+TITLE: Something else\n\nnothing here\n');

    await expect(repository.searchNotes('reading')).resolves.toEqual([
      { id: 'reading', title: 'Reading notes', snippet: '' },
    ]);
    await expect(repository.searchNotes('cramming')).resolves.toEqual([
      {
        id: 'reading',
        title: 'Reading notes',
        snippet: 'spaced repetition works better than cramming',
      },
    ]);
  });

  it('does not offer a note for a query that lives in its metadata', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nbody\n');

    // `#+TITLE:` is metadata, and a snippet made of it would explain nothing.
    await expect(repository.searchNotes('#+TITLE')).resolves.toEqual([]);
  });

  it('sees a note written by the other repository', async () => {
    const storage = createMemoryStorage({
      'notes/reading.org': '#+TITLE: Reading notes\n\nalpha\n',
    });
    const signals = createChangeSignal();
    const journal = createJournalRepository(storage, 'weekly', { signals });
    const notes = createNoteRepository(storage, { signals });
    await expect(journal.searchNotes('alpha')).resolves.toHaveLength(1);

    await notes.save('reading', 'beta');

    // A note and the journal are one workspace: a cache that never hears about
    // the other writer keeps answering from the file as it was.
    await expect(journal.searchNotes('beta')).resolves.toHaveLength(1);
    await expect(journal.searchNotes('alpha')).resolves.toHaveLength(0);
  });

  it('answers nothing for an empty query, like the entry search', async () => {
    const { repository, storage } = harness();
    await storage.writeText('notes/reading.org', '#+TITLE: Reading notes\n\nbody\n');

    await expect(repository.searchNotes('  ')).resolves.toEqual([]);
  });

  describe('queryWorkspace', () => {
    /**
     * A workspace with one tagged entry (carrying an open task due tomorrow), a
     * note about another tag, and an archived note.
     */
    const seeded = () => {
      const harnessed = harness();
      return {
        ...harnessed,
        seed: async () => {
          await harnessed.repository.capture('周报重点 #work\n- [ ] 写总结');
          await harnessed.storage.writeText(
            'notes/reading.org',
            '#+TITLE: Reading notes\n\n间隔重复 #reading\n',
          );
          await harnessed.storage.writeText(
            'notes/old.org',
            '#+TITLE: Archive\n\n旧东西 #archive\n',
          );
        },
      };
    };

    it('filters both kinds of document by tag', async () => {
      const { repository, seed } = seeded();
      await seed();

      const work = await repository.queryWorkspace('tag:work');
      expect(work.entries).toHaveLength(1);
      expect(work.notes).toEqual([]);

      const reading = await repository.queryWorkspace('tag:reading');
      expect(reading.entries).toEqual([]);
      expect(reading.notes.map((note) => note.id)).toEqual(['reading']);
    });

    it('narrows by family and by exclusion', async () => {
      const { repository, seed } = seeded();
      await seed();

      const notes = await repository.queryWorkspace('in:note -tag:archive');
      expect(notes.notes.map((note) => note.id)).toEqual(['reading']);
    });

    it('finds what is unfinished, and what is due soon', async () => {
      const { repository, seed, setNow } = seeded();
      await seed();

      // The harness clock is the 7th; the capture is due the same week.
      setNow(at(2026, 9, 7, 12, 0));
      const open = await repository.queryWorkspace('todo:open');
      expect(open.entries).toHaveLength(1);

      const none = await repository.queryWorkspace('todo:none');
      expect(none.entries).toEqual([]);
      expect(none.notes.map((note) => note.id).sort()).toEqual(['old', 'reading']);
    });

    it('narrows by day, which a note cannot answer', async () => {
      const { repository, seed } = seeded();
      await seed();

      const recent = await repository.queryWorkspace('after:2026-09-01');

      // Entries have a day; notes do not, so a date filter leaves them out.
      expect(recent.entries).toHaveLength(1);
      expect(recent.notes).toEqual([]);
    });

    it('counts what a query matches, uncapped and without building results', async () => {
      const { repository, seed } = seeded();
      await seed();

      // The rail shows this number beside a view, so it has to be the number
      // opening the view would list — both kinds, and nothing dropped by the
      // search limit.
      await expect(repository.countMatches('tag:reading')).resolves.toBe(1);
      await expect(repository.countMatches('in:note')).resolves.toBe(2);
      await expect(repository.countMatches('-tag:work')).resolves.toBe(2);
      await expect(repository.countMatches('tag:nothing')).resolves.toBe(0);
      // A plain query counts both kinds too, which is the path the box takes.
      await expect(repository.countMatches('间隔重复')).resolves.toBe(1);
    });

    it('answers title: and path: from the workspace itself', async () => {
      const { repository, seed } = seeded();
      await seed();

      const titled = await repository.queryWorkspace('title:archive');
      expect(titled.notes.map((note) => note.id)).toEqual(['old']);

      // A note is its own file; a journal entry answers with the bucket holding
      // it, which is what someone means by the path of a thought (`ADR-0049`).
      const inNotes = await repository.queryWorkspace('path:notes/');
      expect(inNotes.notes.map((note) => note.id).sort()).toEqual(['old', 'reading']);
      const inJournal = await repository.queryWorkspace('path:journal/');
      expect(inJournal.entries).toHaveLength(1);
    });

    it('answers plain words the way it always did', async () => {
      const { repository, seed } = seeded();
      await seed();

      // No filters: the two scans, unchanged.
      const found = await repository.queryWorkspace('间隔重复');
      expect(found.entries).toEqual([]);
      expect(found.notes.map((note) => note.id)).toEqual(['reading']);
    });

    it('finds the ends of the graph, and the links that go nowhere', async () => {
      const { repository, storage, seed } = seeded();
      await seed();
      await storage.writeText(
        'notes/linking.org',
        [
          '#+TITLE: Linking notes',
          '',
          '见 [[orgdown://note/reading]]，还提到 [[orgdown://note/deleted]]',
          '',
        ].join('\n'),
      );

      // What points at the reading note.
      const pointing = await repository.queryWorkspace('link:reading');
      expect(pointing.notes.map((note) => note.id)).toEqual(['linking']);

      // US14.3's gap: a note that mentions something the workspace no longer has.
      const broken = await repository.queryWorkspace('has:dangling');
      expect(broken.notes.map((note) => note.id)).toEqual(['linking']);

      // And the same question the other way round.
      const referenced = await repository.queryWorkspace('has:inlink in:note');
      expect(referenced.notes.map((note) => note.id)).toEqual(['reading']);
    });

    it('reaches documents through the edges the user drew', async () => {
      const { repository, storage } = harness();
      await storage.writeText(
        'notes/hit.org',
        '#+TITLE: 燕麦奶\n\n买了燕麦奶 #购物\n',
      );
      await storage.writeText(
        'notes/near.org',
        '#+TITLE: 那家店\n\n顺便记一下：周末排队很长 #购物\n',
      );
      await storage.writeText('notes/far.org', '#+TITLE: 无关\n\n别的事情\n');

      const found = await repository.neighbourhood([{ kind: 'note', id: 'hit' }]);

      // A shared tag is an edge the user drew, and the note at the other end
      // never spells the query (`F-IA-003`).
      expect(found.notes.map((note) => note.id)).toEqual(['near']);
      expect(found.notes[0]?.title).toBe('那家店');
      expect(found.entries).toEqual([]);
    });

    it('reaches a reference in either direction', async () => {
      const { repository, storage } = harness();
      await storage.writeText('notes/target.org', '#+TITLE: 目标\n\n正文\n');
      await storage.writeText(
        'notes/pointing.org',
        '#+TITLE: 指向它\n\n见 [[orgdown://note/target]]\n',
      );

      const found = await repository.neighbourhood([{ kind: 'note', id: 'target' }]);

      expect(found.notes.map((note) => note.id)).toEqual(['pointing']);
    });

    it('offers nothing when the seeds have no edges', async () => {
      const { repository, storage } = harness();
      await storage.writeText('notes/alone.org', '#+TITLE: 独处\n\n没有标签也没有链接\n');
      await storage.writeText('notes/other.org', '#+TITLE: 别的\n\n别的\n');

      const found = await repository.neighbourhood([{ kind: 'note', id: 'alone' }]);

      expect(found).toEqual({ entries: [], notes: [] });
    });

    it('combines filters with `or`, and groups them', async () => {
      const { repository, storage, seed } = seeded();
      await seed();

      const either = await repository.queryWorkspace('tag:work or tag:reading');
      expect(either.entries).toHaveLength(1);
      expect(either.notes.map((note) => note.id)).toEqual(['reading']);

      // The parentheses decide which conditions have to hold together.
      const grouped = await repository.queryWorkspace('(tag:work or tag:reading) todo:none');
      expect(grouped.entries).toEqual([]);
      expect(grouped.notes.map((note) => note.id)).toEqual(['reading']);

      await storage.writeText('notes/idle.org', '#+TITLE: Idle\n\n没有被链接的旧东西\n');
      const without = await repository.queryWorkspace('-旧东西 in:note');
      expect(without.notes.map((note) => note.id)).toEqual(['reading']);
    });

    it('finds what a property says, from the file it was written in', async () => {
      const { repository, storage } = harness();
      await storage.writeText(
        'journal/2026/2026-09-07.org',
        [
          '#+TITLE: 2026-09-07',
          '',
          '* 2026-09-07 Monday',
          '** 09:15 读到一个关于间隔重复的观点',
          '  :PROPERTIES:',
          '  :ID: from-safari',
          '  :CREATED: 2026-09-07T01:15:00.000Z',
          '  :UPDATED: 2026-09-07T01:15:00.000Z',
          '  :CAPTURED_APP: com.apple.Safari',
          '  :CAPTURED_WINDOW: 间隔重复 - 维基百科',
          '  :END:',
          '  正文',
        ].join('\n'),
      );
      await storage.writeText('notes/reading.org', '#+TITLE: 间隔重复\n\n正文\n');

      // The drawer is above the content, so this is the only way to ask about
      // it — and it is what makes the capture context searchable.
      const fromSafari = await repository.queryWorkspace('prop:CAPTURED_APP=com.apple.Safari');
      expect(fromSafari.entries.map((ref) => ref.entry.id)).toEqual(['from-safari']);
      expect(fromSafari.notes).toEqual([]);

      const window = await repository.queryWorkspace('prop:CAPTURED_WINDOW=维基');
      expect(window.entries).toHaveLength(1);

      // A note's keywords are properties too.
      const titled = await repository.queryWorkspace('prop:TITLE=间隔');
      expect(titled.notes.map((note) => note.id)).toEqual(['reading']);
    });
  });
});
