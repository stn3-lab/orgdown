import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { useLinkCompletion, type CaretReport } from './use-link-completion';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** Seeds the notes a picker can offer. */
const seed = (): void => {
  workspaceRef.current = {
    storage: createMemoryStorage({
      'notes/reading-notes.org':
        '#+TITLE: Reading notes\n\n* Summary\nabout it\n* Detail\nmore\n',
      'notes/reading-list.org': '#+TITLE: Reading list\n\nbody\n',
      'notes/chores.org': '#+TITLE: 家务\n\nbody\n',
    }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** A caret report for a document, with no layout measured. */
const report = (text: string, caret: number): CaretReport => ({
  lineText: text,
  lineFrom: 0,
  caret,
  bottom: null,
  left: null,
});

const setUp = (excludeSlug?: string) => {
  const onWrite = vi.fn();
  const view = renderHook(() => useLinkCompletion({ onWrite, excludeSlug }));
  return { ...view, onWrite };
};

describe('useLinkCompletion', () => {
  it('stays quiet until a link is being typed', async () => {
    seed();
    const { result } = setUp();

    act(() => result.current.onCaretContext(report('just a thought', 15)));

    expect(result.current.menu).toBeNull();
    expect(result.current.rows).toEqual([]);
    // And the keys stay the editor's while there is nothing to choose from.
    expect(result.current.onMenuKey('Enter')).toBe(false);
  });

  it('offers the notes that match what was typed', async () => {
    seed();
    const { result } = setUp();

    act(() => result.current.onCaretContext(report('see [[read', 10)));
    await waitFor(() => expect(result.current.rows).toHaveLength(2));

    expect(result.current.menu?.fragment.query).toBe('read');
    expect(result.current.rows.map((row) => row.label)).toEqual(['Reading list', 'Reading notes']);
  });

  it('leaves out the note the caller is writing', async () => {
    seed();
    const { result } = setUp('reading-notes');

    act(() => result.current.onCaretContext(report('see [[read', 10)));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    // Linking a note to itself would put nothing in anyone's backlinks.
    expect(result.current.rows[0]?.id).toBe('reading-list');
  });

  it('writes the reference the row stands for, and closes', async () => {
    seed();
    const { result, onWrite } = setUp();
    act(() => result.current.onCaretContext(report('see [[家务', 7)));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    act(() => {
      expect(result.current.onMenuKey('Enter')).toBe(true);
    });

    expect(onWrite).toHaveBeenCalledWith(
      { from: 4, to: 7 },
      '[[orgdown://note/chores][家务]]',
    );
    expect(result.current.menu).toBeNull();
  });

  it('consumes Enter even when nothing matches', async () => {
    seed();
    const { result, onWrite } = setUp();
    act(() => result.current.onCaretContext(report('see [[zzz', 9)));
    await waitFor(() => expect(result.current.rows).toEqual([]));

    // A half-typed link is not a line to split, and the menu says so on screen.
    expect(result.current.onMenuKey('Enter')).toBe(true);
    expect(onWrite).not.toHaveBeenCalled();
  });

  it('puts itself away on Escape without writing anything', async () => {
    seed();
    const { result, onWrite } = setUp();
    act(() => result.current.onCaretContext(report('see [[', 6)));
    expect(result.current.menu).not.toBeNull();

    act(() => {
      expect(result.current.onMenuKey('Escape')).toBe(true);
    });

    expect(result.current.menu).toBeNull();
    expect(onWrite).not.toHaveBeenCalled();
  });

  it('walks the rows and wraps at both ends', async () => {
    seed();
    const { result } = setUp();
    act(() => result.current.onCaretContext(report('[[', 2)));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));

    act(() => {
      result.current.onMenuKey('ArrowDown');
    });
    expect(result.current.activeIndex).toBe(1);

    act(() => {
      result.current.onMenuKey('ArrowUp');
      result.current.onMenuKey('ArrowUp');
    });
    expect(result.current.activeIndex).toBe(2);
  });

  it('opens a note\u2019s sections on Tab, whole note first', async () => {
    seed();
    const { result, onWrite } = setUp();
    act(() => result.current.onCaretContext(report('see [[Reading notes', 19)));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));

    act(() => {
      expect(result.current.onMenuKey('Tab')).toBe(true);
    });

    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(result.current.scope).toBe('sections');
    // The whole note stays the first row, so Enter twice is a plain reference.
    expect(result.current.rows.map((row) => row.label)).toEqual([
      'Reading notes',
      'Summary',
      'Detail',
    ]);

    act(() => result.current.select(0));

    expect(onWrite).toHaveBeenCalledWith(
      { from: 4, to: 19 },
      '[[orgdown://note/reading-notes][Reading notes]]',
    );
  });

  it('offers a note\u2019s named blocks beside its headings', async () => {
    /*
     * A block someone named is a place inside the note, so it is something a
     * `[[…]]` can point at — and a cross-document reference to one needs no
     * syntax of its own (`ADR-0018`).
     */
    seed();
    workspaceRef.current = {
      ...(workspaceRef.current as Workspace),
      storage: createMemoryStorage({
        'notes/reading-notes.org': [
          '#+TITLE: Reading notes',
          '',
          '* Summary',
          'about it',
          '',
          '#+NAME: 间隔的那句话',
          '每次"想起来"都在加固那条路径。',
          '',
        ].join('\n'),
      }),
    };
    const { result } = setUp();

    act(() => result.current.onCaretContext(report('see [[Reading notes', 19)));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    act(() => {
      result.current.onMenuKey('Tab');
    });

    // The note's text is fetched when the picker opens, so the rows arrive a
    // moment after the scope does.
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(result.current.scope).toBe('sections');
    expect(result.current.rows.map((row) => [row.label, row.detail])).toEqual([
      ['Reading notes', '整篇'],
      ['Summary', null],
      // Labelled as a block: a paragraph drawn as a heading would be a lie.
      ['每次"想起来"都在加固那条路径。', '块'],
    ]);
  });

  it('writes a reference to the section that was chosen', async () => {
    seed();
    const { result, onWrite } = setUp();
    act(() => result.current.onCaretContext(report('see [[Reading notes', 19)));
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    act(() => {
      result.current.onMenuKey('Tab');
    });
    await waitFor(() => expect(result.current.rows).toHaveLength(3));

    // Row 2 is `Detail`, the second heading of the note.
    act(() => result.current.select(2));

    /*
     * The reference carries the section, and the label says which one it is:
     * "see Reading notes, the Detail bit" is what the sentence meant.
     */
    expect(onWrite).toHaveBeenCalledWith(
      { from: 4, to: 19 },
      '[[orgdown://note/reading-notes#detail][Reading notes › Detail]]',
    );
    expect(result.current.menu).toBeNull();
  });
});
