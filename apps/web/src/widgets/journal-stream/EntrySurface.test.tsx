import { act, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EditorView } from '@codemirror/view';
import { headingClassFor } from '@/shared/components/org-heading';
import EntrySurface, { type EntrySurfaceHandle } from './EntrySurface';

// Link completion reads the workspace's notes; an entry's text surface does not
// need them to be exercised here.
vi.mock('@/features/link-completion', () => ({
  useLinkCompletion: () => ({
    menu: null,
    scope: [],
    rows: [],
    activeIndex: 0,
    onSelect: vi.fn(),
    setActiveIndex: vi.fn(),
    onCaretContext: vi.fn(),
    onMenuKey: () => false,
    select: vi.fn(),
  }),
}));

/** The reading a far entry shows, which is also the way into its editor. */
const reading = (name: string | RegExp = /讲一件事/u) =>
  screen.getByRole('button', { name });

/**
 * Renders the surface with the callbacks a card supplies.
 * @param content - The text the file holds.
 * @param options - Extra props for one test.
 * @returns The render result and the spies.
 */
const renderSurface = (
  content = '讲一件事',
  options: {
    readonly onSave?: (text: string) => Promise<void>;
    readonly onChoose?: () => void;
    readonly onBeforeSwap?: (surface: HTMLElement) => void;
    readonly onAfterSwap?: () => void;
    readonly onNavigateBoundary?: (direction: 'before' | 'after') => void;
    readonly headlineLevel?: number;
  } = {},
) => {
  const handle = createRef<EntrySurfaceHandle>();
  const onSave = vi.fn(options.onSave ?? (() => Promise.resolve()));
  const onSaved = vi.fn();
  const view = render(
    <EntrySurface
      ref={handle}
      content={content}
      headlineLevel={options.headlineLevel ?? 1}
      onSave={onSave}
      onSaved={onSaved}
      onChoose={options.onChoose}
      onBeforeSwap={options.onBeforeSwap}
      onAfterSwap={options.onAfterSwap}
      onNavigateBoundary={options.onNavigateBoundary}
      onDeleteRequest={() => undefined}
    />,
  );
  return { handle, onSave, onSaved, ...view };
};

/** Opens the editor under the click, and returns its content element. */
const openEditor = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string | RegExp = /讲一件事/u,
) => {
  await user.click(reading(name));
  const editor = await screen.findByLabelText('编辑条目');
  await user.click(editor);
  return editor;
};

describe('EntrySurface', () => {
  it('reads as text until the entry is reached, then opens the editor', async () => {
    const user = userEvent.setup();
    renderSurface();

    // jsdom has no viewport, so the entry is far: it reads, and it is not a
    // second editor nobody asked for (`ADR-0291`).
    expect(screen.queryByLabelText('编辑条目')).not.toBeInTheDocument();
    expect(reading()).toHaveTextContent('讲一件事');

    await user.click(reading());
    expect(await screen.findByLabelText('编辑条目')).toBeInTheDocument();
  });

  it('does not add the page minimum height to an entry editor', async () => {
    const user = userEvent.setup();
    renderSurface('只有一个标题');

    const editor = await openEditor(user, /只有一个标题/u);
    const surface = editor.closest<HTMLElement>('[data-org-editor="true"]');

    expect(surface).not.toBeNull();
    expect(surface?.style.minHeight).toBe('0');
  });

  it('draws an entry with the same heading and list reading as a note', () => {
    renderSurface(['今天', '** 一个标题', '- 一项内容'].join('\n'));

    const entry = screen.getByRole('button', { name: /一个标题/ });
    const title = screen.getByText('一个标题');
    expect(title.parentElement).toHaveClass(...headingClassFor(2).split(' '));
    expect(entry).not.toHaveTextContent('**');
    expect(entry).toHaveTextContent('•');
    expect(entry).toHaveTextContent('一项内容');
  });

  it('folds a drawer in the reading the way the editor will draw it', () => {
    renderSurface('今天\n:LOGBOOK:\nCLOCK: [2026-09-14 Mon 09:00]--[09:30]\n:END:');

    expect(
      screen.getByText(':LOGBOOK:').closest('[data-org-compact-source]'),
    ).not.toBeNull();
    expect(screen.queryByText(/CLOCK:/u)).not.toBeInTheDocument();
  });

  it('draws the entry first line at the heading level stored by its bucket', () => {
    renderSurface('今天做判断\n- 先写清楚选择的标准', { headlineLevel: 2 });

    const title = screen.getByText('今天做判断');
    expect(title.parentElement).toHaveClass(...headingClassFor(2).split(' '));
    expect(screen.getByText('先写清楚选择的标准')).toBeInTheDocument();
  });

  it('saves the entry content without the heading restored for display', async () => {
    const user = userEvent.setup();
    const { onSave } = renderSurface('今天做判断', { headlineLevel: 2 });
    await openEditor(user, /今天做判断/u);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('改过的判断');

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('改过的判断'));
  });

  it('reveals a heading through the note editor live preview', async () => {
    const user = userEvent.setup();
    renderSurface(['今天', '** 一个标题', '- 一项内容'].join('\n'));

    await user.click(screen.getByRole('button', { name: /一个标题/ }));
    const editor = await screen.findByLabelText('编辑条目');
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The editor did not mount.');
    }

    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.toString().indexOf('一个标题') } });
    });

    await waitFor(() => {
      const prefix = editor.querySelector('[data-org-heading-prefix-face="source"]');
      expect(prefix?.textContent).toBe('** ');
      expect(prefix).toHaveClass('cm-org-heading-prefix', 'cm-org-heading-prefix-2');
    });
  });

  it('reports both sides of a reading/editor swap in commit order', async () => {
    const user = userEvent.setup();
    const events: string[] = [];
    const onBeforeSwap = vi.fn<(surface: HTMLElement) => void>(() => {
      expect(document.querySelector('[data-org-editor="true"]')).toBeNull();
      events.push('before');
    });
    const onAfterSwap = vi.fn(() => {
      expect(document.querySelector('[data-org-editor="true"]')).not.toBeNull();
      events.push('after');
    });
    renderSurface('讲一件事', { onBeforeSwap, onAfterSwap });

    await user.click(reading());

    expect(onBeforeSwap).toHaveBeenCalledTimes(1);
    expect(onBeforeSwap.mock.calls[0]?.[0]).toBeInstanceOf(HTMLElement);
    expect(onAfterSwap).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['before', 'after']);
  });

  it('holds the reading height while CodeMirror revises off-screen estimates', async () => {
    const user = userEvent.setup();
    renderSurface();

    const readingButton = reading();
    const surface = readingButton.parentElement;
    if (surface === null) {
      throw new Error('The reading surface has no root.');
    }
    surface.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        top: 0,
        right: 800,
        bottom: 420,
        left: 0,
        width: 800,
        height: 420,
        toJSON: () => ({}),
      }) as DOMRect;

    await user.click(readingButton);

    expect(await screen.findByLabelText('编辑条目')).toBeInTheDocument();
    expect(surface.style.minHeight).toBe('420px');
    await waitFor(() => expect(surface.style.minHeight).toBe('420px'));
  });

  it('writes once the typing has rested, without a save command', async () => {
    const user = userEvent.setup();
    const { onSave } = renderSurface();
    await openEditor(user);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('改过的内容');

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(onSave).toHaveBeenCalledWith('改过的内容');
  });

  it('writes at once when the writer leaves the entry', async () => {
    const user = userEvent.setup();
    const { onSave } = renderSurface();
    await openEditor(user);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('留下的内容');
    await user.click(document.body);

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('留下的内容'));
  });

  it('lets one write finish before the next one starts', async () => {
    const user = userEvent.setup();
    let release = (): void => undefined;
    const first = new Promise<void>((resolve) => {
      release = resolve;
    });
    const onSave = vi
      .fn<(text: string) => Promise<void>>()
      .mockReturnValueOnce(first)
      .mockResolvedValue(undefined);
    const { handle } = renderSurface('讲一件事', { onSave });
    await openEditor(user);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('第一版');
    await act(async () => {
      void handle.current?.flush();
    });
    expect(onSave).toHaveBeenCalledTimes(1);

    await user.paste('-续');
    await act(async () => {
      void handle.current?.flush();
    });

    /*
     * The second write has the newer text, but it waits: two writes racing over
     * one file could land out of order, and the older sentence would win.
     */
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
      await first;
    });
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    expect(onSave).toHaveBeenLastCalledWith('第一版-续');
  });

  it('does not write an entry the writer emptied, and offers the delete', async () => {
    const user = userEvent.setup();
    const { handle, onSave } = renderSurface();
    const editor = await openEditor(user);

    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Backspace}');
    await act(async () => {
      await handle.current?.flush();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('这条是空的');
    expect(screen.getByRole('button', { name: '删除这条' })).toBeInTheDocument();
    expect(editor).toBeInTheDocument();
  });

  it('says a write failed, keeps the text, and tries again', async () => {
    const user = userEvent.setup();
    const onSave = vi
      .fn<(text: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValue(undefined);
    const { handle } = renderSurface('讲一件事', { onSave });
    const editor = await openEditor(user);

    await user.keyboard('{Control>}a{/Control}');
    await user.paste('没能存上的内容');
    await act(async () => {
      await handle.current?.flush();
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('没存上');
    // The words are still on screen: a failed write is not a discarded one.
    expect(editor).toHaveTextContent('没能存上的内容');

    await user.click(screen.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('chooses an entry instead of opening its editor while picking', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    renderSurface('讲一件事', { onChoose });

    await user.click(reading());

    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('编辑条目')).not.toBeInTheDocument();
  });

  it('asks its host to continue when an arrow leaves either edge', async () => {
    const user = userEvent.setup();
    const onNavigateBoundary = vi.fn();
    renderSurface('讲一件事', { onNavigateBoundary });
    const editor = await openEditor(user);
    const view = EditorView.findFromDOM(editor as HTMLElement);
    if (view === null) {
      throw new Error('The editor did not mount.');
    }

    act(() => {
      view.dispatch({ selection: { anchor: view.state.doc.length } });
      view.focus();
    });
    // Caret context is reported once per animation frame.
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    await user.keyboard('{ArrowDown}');
    expect(onNavigateBoundary).toHaveBeenLastCalledWith('after');

    act(() => {
      view.dispatch({ selection: { anchor: 0 } });
      view.focus();
    });
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    await user.keyboard('{ArrowUp}');
    expect(onNavigateBoundary).toHaveBeenLastCalledWith('before');
  });

  it('adopts text replaced from outside while nobody is typing', async () => {
    const { rerender } = renderSurface();

    rerender(
      <EntrySurface
        content="外面改过的内容"
        headlineLevel={1}
        onSave={() => Promise.resolve()}
        onDeleteRequest={() => undefined}
      />,
    );

    expect(await screen.findByText('外面改过的内容')).toBeInTheDocument();
    expect(screen.queryByText('讲一件事')).not.toBeInTheDocument();
  });
});
