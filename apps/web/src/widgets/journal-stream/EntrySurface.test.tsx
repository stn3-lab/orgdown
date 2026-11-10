import { act, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
const reading = () => screen.getByRole('button', { name: /讲一件事/ });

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
  } = {},
) => {
  const handle = createRef<EntrySurfaceHandle>();
  const onSave = vi.fn(options.onSave ?? (() => Promise.resolve()));
  const onSaved = vi.fn();
  const view = render(
    <EntrySurface
      ref={handle}
      content={content}
      onSave={onSave}
      onSaved={onSaved}
      onChoose={options.onChoose}
      onBeforeSwap={options.onBeforeSwap}
      onAfterSwap={options.onAfterSwap}
      onDeleteRequest={() => undefined}
    />,
  );
  return { handle, onSave, onSaved, ...view };
};

/** Opens the editor under the click, and returns its content element. */
const openEditor = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(reading());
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

  it('adopts text replaced from outside while nobody is typing', async () => {
    const { rerender } = renderSurface();

    rerender(
      <EntrySurface
        content="外面改过的内容"
        onSave={() => Promise.resolve()}
        onDeleteRequest={() => undefined}
      />,
    );

    expect(await screen.findByText('外面改过的内容')).toBeInTheDocument();
    expect(screen.queryByText('讲一件事')).not.toBeInTheDocument();
  });
});
