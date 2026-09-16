import { describe, expect, it } from 'vitest';
import { applyEdit, applyStep, createUndoStack, type UndoableEdit } from './undo-stack.ts';

/** A carrier that only remembers what it was told. */
const carrierWith = (files: Record<string, string>) => {
  const written: Record<string, string> = { ...files };
  const removed: string[] = [];
  return {
    written,
    removed,
    carrier: {
      writeText: async (path: string, text: string) => {
        written[path] = text;
      },
      remove: async (path: string) => {
        delete written[path];
        removed.push(path);
      },
    },
  };
};

const edit = (before: string, after: string, path = 'journal/2026/2026-09-07.org'): UndoableEdit => ({
  path,
  before,
  after,
});

/** What the stack returns for a step that wrote one file. */
const stepOf = (one: UndoableEdit) => ({ edits: [one] });

describe('createUndoStack', () => {
  it('starts empty', () => {
    const stack = createUndoStack();

    expect(stack.canUndo).toBe(false);
    expect(stack.canRedo).toBe(false);
    expect(stack.undo()).toBeNull();
    expect(stack.redo()).toBeNull();
  });

  it('steps back to the previous text and forward again', () => {
    const stack = createUndoStack();
    stack.record(edit('', 'first'));
    stack.record(edit('first', 'second'));

    expect(stack.undo()).toEqual(stepOf(edit('first', 'second')));
    expect(stack.undo()).toEqual(stepOf(edit('', 'first')));
    expect(stack.canUndo).toBe(false);

    expect(stack.redo()).toEqual(stepOf(edit('', 'first')));
    expect(stack.redo()).toEqual(stepOf(edit('first', 'second')));
    expect(stack.canRedo).toBe(false);
  });

  it('discards the redo branch once a new edit is recorded', () => {
    const stack = createUndoStack();
    stack.record(edit('', 'first'));
    stack.undo();

    expect(stack.canRedo).toBe(true);

    stack.record(edit('', 'different'));

    expect(stack.canRedo).toBe(false);
    expect(stack.depth).toBe(1);
  });

  it('drops the oldest steps beyond the limit', () => {
    const stack = createUndoStack({ limit: 2 });
    stack.record(edit('a', 'b'));
    stack.record(edit('b', 'c'));
    stack.record(edit('c', 'd'));

    expect(stack.depth).toBe(2);
    expect(stack.undo()).toEqual(stepOf(edit('c', 'd')));
    expect(stack.undo()).toEqual(stepOf(edit('b', 'c')));
    // The first step was dropped, so history stops at the oldest kept one.
    expect(stack.canUndo).toBe(false);
  });

  it('treats a limit below one as one', () => {
    const stack = createUndoStack({ limit: 0 });
    stack.record(edit('a', 'b'));
    stack.record(edit('b', 'c'));

    expect(stack.depth).toBe(1);
  });

  it('carries the absence of a file as a fact, not as an empty one', () => {
    const stack = createUndoStack();
    stack.record({ path: 'notes/new.org', before: null, after: '#+TITLE: T\n' });

    expect(stack.undo()).toEqual(
      stepOf({ path: 'notes/new.org', before: null, after: '#+TITLE: T\n' }),
    );
  });

  it('treats a batch as one step', () => {
    const stack = createUndoStack();
    stack.recordAll([edit('a', 'b', 'notes/one.org'), edit('c', 'd', 'notes/two.org')]);

    /*
     * Renaming a tag rewrites every file that mentions it. Stepping back
     * through those one file at a time would not be an undo of what the user
     * did; the whole action comes back at once.
     */
    expect(stack.depth).toBe(1);
    expect(stack.undo()?.edits).toEqual([
      edit('a', 'b', 'notes/one.org'),
      edit('c', 'd', 'notes/two.org'),
    ]);
    expect(stack.canUndo).toBe(false);
  });

  it('does not record an empty batch', () => {
    const stack = createUndoStack();

    // Nothing happened, so there is nothing to step back to.
    stack.recordAll([]);

    expect(stack.canUndo).toBe(false);
    expect(stack.depth).toBe(0);
  });
});

describe('applyEdit', () => {
  it('writes the text a step remembers', async () => {
    const { carrier, written } = carrierWith({ 'notes/a.org': 'now' });

    await applyEdit(carrier, { path: 'notes/a.org', before: 'then', after: 'now' }, 'before');

    expect(written['notes/a.org']).toBe('then');
  });

  it('removes the file when the step remembers no file at all', async () => {
    const { carrier, written, removed } = carrierWith({ 'notes/new.org': 'created' });

    await applyEdit(carrier, { path: 'notes/new.org', before: null, after: 'created' }, 'before');

    // Undoing the creation of a file has to remove it; leaving an empty file
    // behind is litter that shows up in every listing.
    expect(written['notes/new.org']).toBeUndefined();
    expect(removed).toEqual(['notes/new.org']);
  });

  it('restores a file a later step deleted', async () => {
    const { carrier, written } = carrierWith({});

    await applyEdit(carrier, { path: 'notes/gone.org', before: 'body\n', after: null }, 'before');

    expect(written['notes/gone.org']).toBe('body\n');
  });
});

describe('applyStep', () => {
  it('applies every write an action made', async () => {
    const { carrier, written } = carrierWith({
      'notes/one.org': 'one now',
      'notes/two.org': 'two now',
    });

    await applyStep(
      carrier,
      {
        edits: [
          { path: 'notes/one.org', before: 'one then', after: 'one now' },
          { path: 'notes/two.org', before: 'two then', after: 'two now' },
        ],
      },
      'before',
    );

    expect(written).toMatchObject({ 'notes/one.org': 'one then', 'notes/two.org': 'two then' });
  });

  it('applies the writes in the order they were made', async () => {
    const { carrier, written } = carrierWith({});

    // Two writes to one file only make sense in sequence.
    await applyStep(
      carrier,
      {
        edits: [
          { path: 'notes/a.org', before: null, after: 'first' },
          { path: 'notes/a.org', before: 'first', after: 'second' },
        ],
      },
      'after',
    );

    expect(written['notes/a.org']).toBe('second');
  });
});
