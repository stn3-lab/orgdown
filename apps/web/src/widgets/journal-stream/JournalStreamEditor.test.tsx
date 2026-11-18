import { act, createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import JournalStreamEditor, {
  type JournalStreamEditorHandle,
} from './JournalStreamEditor';

// Link completion belongs to pages with a note repository. The mapping tests
// exercise the editor itself; JournalPage.entry-links.test.tsx covers `[[`.
vi.mock('@/features/link-completion', () => ({
  useLinkCompletion: () => ({
    menu: null,
    scope: 'notes',
    rows: [],
    activeIndex: 0,
    setActiveIndex: vi.fn(),
    onCaretContext: vi.fn(),
    onMenuKey: () => false,
    select: vi.fn(),
  }),
}));

const refOf = (
  id: string,
  content: string,
  createdAt = '2026-11-12T01:00:00.000Z',
): JournalEntryRef =>
  ({
    bucket: {
      id: '2026-11-12',
      path: 'journal/2026/2026-11-12.org',
    },
    entry: {
      id,
      content,
      headlineLevel: 2,
      createdAt,
      updatedAt: createdAt,
      day: '2026-11-12',
      properties: new Map(),
    },
  }) as unknown as JournalEntryRef;

afterEach(() => {
  vi.useRealTimers();
});

describe('JournalStreamEditor', () => {
  it('renders one CodeMirror and routes an edit back to its bucket', async () => {
    const first = refOf('first', '09:00 First record');
    const second = refOf(
      'second',
      '09:05 Second record',
      '2026-11-12T01:05:00.000Z',
    );
    const onSave = vi.fn(async () => undefined);
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[first, second]}
        onSave={onSave}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The stream editor did not mount.');
    }

    const from = view.state.doc.toString().indexOf('First record');
    act(() => {
      view.dispatch({
        changes: {
          from,
          to: from + 'First record'.length,
          insert: 'First thought',
        },
      });
    });

    await act(async () => {
      await ref.current?.flush();
    });

    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(first, '09:00 First thought');
    expect(ref.current?.isDirty()).toBe(false);
  });

  it('inserts older history above the same editor without rebuilding it', async () => {
    const current = refOf('current', '09:00 Current record');
    const older = refOf(
      'older',
      '08:00 Older record',
      '2026-11-12T00:00:00.000Z',
    );
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[current]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    act(() => {
      ref.current?.insertOlder([older]);
    });

    await waitFor(() =>
      expect(view?.state.doc.toString()).toBe(
        '08:00 Older record\n\n09:00 Current record',
      ),
    );
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
  });

  it('appends a newly captured entry without remounting the stream', async () => {
    const current = refOf('current', '09:00 Current record');
    const newer = refOf(
      'newer',
      '09:10 New record',
      '2026-11-12T01:10:00.000Z',
    );
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[current]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    act(() => {
      ref.current?.appendEntries([newer]);
    });

    await waitFor(() =>
      expect(view?.state.doc.toString()).toBe(
        '09:00 Current record\n\n09:10 New record',
      ),
    );
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);
  });

  it('reorders entries in place when capture times change', async () => {
    const first = refOf('first', '09:00 First record');
    const second = refOf(
      'second',
      '09:05 Second record',
      '2026-11-12T01:05:00.000Z',
    );
    const ref = createRef<JournalStreamEditorHandle>();
    const { rerender } = render(
      <JournalStreamEditor
        ref={ref}
        entries={[first, second]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    rerender(
      <JournalStreamEditor
        ref={ref}
        entries={[
          refOf(
            'second',
            '09:05 Second record',
            '2026-11-12T00:55:00.000Z',
          ),
          first,
        ]}
        onSave={vi.fn(async () => undefined)}
      />,
    );

    await waitFor(() =>
      expect(view?.state.doc.toString()).toBe(
        '09:05 Second record\n\n09:00 First record',
      ),
    );
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);
  });

  it('removes deleted entries from the one document', async () => {
    const first = refOf('first', '09:00 First record');
    const second = refOf(
      'second',
      '09:05 Second record',
      '2026-11-12T01:05:00.000Z',
    );
    const ref = createRef<JournalStreamEditorHandle>();
    const { rerender } = render(
      <JournalStreamEditor
        ref={ref}
        entries={[first, second]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    rerender(
      <JournalStreamEditor
        ref={ref}
        entries={[second]}
        onSave={vi.fn(async () => undefined)}
      />,
    );

    await waitFor(() =>
      expect(view?.state.doc.toString()).toBe('09:05 Second record'),
    );
    expect(ref.current?.contentOf(first)).toBeNull();
  });

  it('adopts an external rewrite of a clean entry', async () => {
    const first = refOf('first', '09:00 First record');
    const ref = createRef<JournalStreamEditorHandle>();
    const { rerender } = render(
      <JournalStreamEditor
        ref={ref}
        entries={[first]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    rerender(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 Changed elsewhere')]}
        onSave={vi.fn(async () => undefined)}
      />,
    );

    await waitFor(() =>
      expect(view?.state.doc.toString()).toBe('09:00 Changed elsewhere'),
    );
    expect(ref.current?.contentOf(first)).toBe('09:00 Changed elsewhere');
    expect(ref.current?.isDirty()).toBe(false);
  });

  it('keeps an unsaved draft when its file changes elsewhere', async () => {
    const first = refOf('first', '09:00 First record');
    const onSave = vi.fn(async () => undefined);
    const ref = createRef<JournalStreamEditorHandle>();
    const { rerender } = render(
      <JournalStreamEditor ref={ref} entries={[first]} onSave={onSave} />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The stream editor did not mount.');
    }

    const from = view.state.doc.toString().indexOf('First record');
    act(() => {
      view.dispatch({
        changes: {
          from,
          to: from + 'First record'.length,
          insert: 'Unsaved draft',
        },
      });
    });

    rerender(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 Changed elsewhere')]}
        onSave={onSave}
      />,
    );

    await waitFor(() =>
      expect(view.state.doc.toString()).toBe('09:00 Unsaved draft'),
    );
    expect(ref.current?.contentOf(first)).toBe('09:00 Unsaved draft');
    expect(ref.current?.isDirty()).toBe(true);

    await act(async () => {
      await ref.current?.flush();
    });
    expect(onSave).toHaveBeenCalledWith(first, '09:00 Unsaved draft');
  });

  it('keeps a trailing blank line through a normalised file refresh', async () => {
    const first = refOf('first', '09:00 First record');
    const ref = createRef<JournalStreamEditorHandle>();
    const onSave = vi.fn(async () => undefined);
    const { rerender } = render(
      <JournalStreamEditor ref={ref} entries={[first]} onSave={onSave} />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The stream editor did not mount.');
    }

    act(() => {
      view.dispatch({
        changes: { from: view.state.doc.length, insert: '\n' },
        selection: { anchor: view.state.doc.length + 1 },
      });
    });
    await act(async () => {
      await ref.current?.flush();
    });

    /*
     * The file layer trims a content-only blank line. The refresh that follows
     * must not replace the editor with that trimmed copy while the caret is
     * still on the deliberate blank line.
     */
    rerender(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 First record')]}
        onSave={onSave}
      />,
    );

    await waitFor(() => {
      expect(view.state.doc.toString()).toBe('09:00 First record\n');
      expect(view.state.selection.main.head).toBe(view.state.doc.length);
    });
    expect(EditorView.findFromDOM(editor as HTMLElement)).toBe(view);
  });

  it('draws the date and time in the source gutter, not the document', async () => {
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 First record')]}
        onSave={vi.fn(async () => undefined)}
      />,
    );
    const editor = await screen.findByLabelText('随记');
    const view = EditorView.findFromDOM(editor as HTMLElement);

    await waitFor(() =>
      expect(
        document.querySelector('[data-journal-entry-ruler="first"]'),
      ).not.toBeNull(),
    );
    expect(document.querySelector('.cm-journalRuler')).not.toBeNull();
    expect(document.querySelector('[data-journal-entry-marker]')).toBeNull();
    expect(view?.state.doc.toString()).toBe('09:00 First record');
  });

  it('keeps the clock gutter when fold controls are turned off', async () => {
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 First record')]}
        onSave={vi.fn(async () => undefined)}
        showGutter={false}
      />,
    );
    const editor = await screen.findByLabelText('随记');

    expect(editor.closest('.cm-editor')).toHaveAttribute(
      'data-org-gutters',
      'false',
    );
    await waitFor(() =>
      expect(
        document.querySelector('[data-journal-entry-ruler="first"]'),
      ).not.toBeNull(),
    );
    expect(document.querySelector('.cm-journalRuler')).not.toBeNull();
  });

  it('marks every source line of the revealed entry', async () => {
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[refOf('first', '09:00 First record\n\ncontinued')]}
        onSave={vi.fn(async () => undefined)}
        highlightedEntryId="first"
      />,
    );

    const editor = await screen.findByLabelText('随记');
    await waitFor(() => {
      expect(
        editor.querySelectorAll(
          '.cm-line[data-journal-entry-id="first"][data-highlighted="true"]',
        ),
      ).not.toHaveLength(0);
    });
  });

  it('draws links with the document editor’s live preview', async () => {
    const ref = createRef<JournalStreamEditorHandle>();
    render(
      <JournalStreamEditor
        ref={ref}
        entries={[
          refOf('first', '09:00 First record'),
          refOf(
            'second',
            '09:05 source [[https://example.com][example]]',
            '2026-11-12T01:05:00.000Z',
          ),
        ]}
        onSave={vi.fn(async () => undefined)}
      />,
    );

    const editor = await screen.findByLabelText('随记');
    await waitFor(() => {
      expect(editor).toHaveTextContent('example');
    });
    expect(editor).not.toHaveTextContent('[[https://example.com]');
  });
});
