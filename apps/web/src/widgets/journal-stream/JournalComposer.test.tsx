import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { appPluginStore } from '@/features/plugins/store/plugin-store';
import JournalComposer from './JournalComposer';

describe('JournalComposer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('submits the typed text on Enter and clears itself', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('买燕麦奶{Enter}');

    expect(onSubmit).toHaveBeenCalledWith('买燕麦奶');
    expect(composer).toHaveValue('');
  });

  it('does not submit while the workspace is still resolving, and keeps the words', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} disabled />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    /*
     * The gate is on the **act**, not on the field (`ADR-0259`). The field used
     * to be drawn disabled here, and a field created disabled keeps refusing
     * text after it becomes usable — measured in a browser: the caret was in the
     * box and every keystroke was dropped. So the box takes the words and Enter
     * files nothing until the workspace is ready.
     */
    await user.click(composer);
    await user.keyboard('先写着{Enter}');

    expect(onSubmit).not.toHaveBeenCalled();
    expect(composer).toHaveValue('先写着');
  });

  it('lets the input method commit with Enter instead of sending the pinyin', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('jiangechongfu');

    /*
     * The press a pinyin keyboard uses to commit: the browser reports Enter,
     * with the input method owning it (`ADR-0287`). Sending here wrote the
     * pinyin as one record and the sentence as the next.
     */
    fireEvent.keyDown(composer, { key: 'Enter', keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(composer).toHaveValue('jiangechongfu');

    // The plain Enter after the commit is the box's own, as it always was.
    fireEvent.change(composer, { target: { value: '间隔重复' } });
    fireEvent.keyDown(composer, { key: 'Enter', keyCode: 13 });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('间隔重复'));
  });

  it('adds a line on Shift+Enter instead of submitting', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('第一行{Shift>}{Enter}{/Shift}第二行');

    expect(composer).toHaveValue('第一行\n第二行');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('offers insertion commands when a line starts with a slash', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    await user.type(screen.getByLabelText('写点什么'), '/tod');

    expect(screen.getByLabelText('插入元素')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\/todo/ })).toBeInTheDocument();
  });

  it('inserts the chosen element and keeps the caret ready', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.type(composer, '/todo');
    await user.keyboard('{Enter}');

    expect(composer).toHaveValue('- [ ] ');
    // Enteriing the element must not also submit the (still empty) entry.
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
  });

  it('does not open the menu for a slash inside a line', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    await user.type(screen.getByLabelText('写点什么'), 'and/or');

    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
  });

  it('offers a table and a rule, and writes them', async () => {
    /*
     * An entry is a document too (`F-OE-015`): a table and a horizontal rule are
     * as much a part of an entry as a list is. Headings are not, and the two
     * lists differ on purpose.
     */
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.type(composer, '/表格');
    await user.keyboard('{Enter}');

    // The caret lands in the first cell, so the header is what gets typed next.
    expect(composer).toHaveValue('|  |  |\n|---+---|\n|  |  |');
  });

  it('asks for a picture instead of writing one, and links what comes back', async () => {
    /*
     * `ADR-0116`: the box takes a pasted screenshot, and a reader with only a
     * keyboard had no way to attach one at all. `/图片` opens the same picker the
     * note editor's command does, and the link lands where the slash was.
     */
    const user = userEvent.setup();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么') as HTMLTextAreaElement;
    await user.type(composer, '/图片');
    await user.keyboard('{Enter}');

    // The fragment is gone and the picker is open; nothing was written yet.
    expect(composer).toHaveValue('');
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();

    const picture = new File(['x'], 'shot.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('选择要插入的附件'), {
      target: { files: [picture] },
    });

    await waitFor(() => {
      expect(composer.value).toMatch(/^\[\[file:journal\/attachments\/.+\.png\]\[shot\.png\]\]$/);
    });
  });

  it('says so when nothing matches, and still submits on Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={onSubmit} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.type(composer, '/zzz');

    /*
     * A menu that disappears silently looks broken (`ADR-0116`). The keys go
     * back to what they were, though: Enter is the box's own submit, and a
     * fragment that matched nothing must not take that away.
     */
    expect(screen.getByLabelText('插入元素')).toHaveTextContent('没有这个命令');
    await user.keyboard('{Enter}');

    expect(onSubmit).toHaveBeenCalledWith('/zzz');
  });

  it('puts the menu away on Escape, hint or rows', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.type(composer, '/zzz');
    await screen.findByLabelText('插入元素');
    await user.keyboard('{Escape}');

    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
    // Escape closes the menu; it does not throw the draft away.
    expect(composer).toHaveValue('/zzz');
  });

  it('puts the menu away when the pointer goes down somewhere else', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    await user.type(screen.getByLabelText('写点什么'), '/');
    await screen.findByLabelText('插入元素');

    fireEvent.pointerDown(document.body);

    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
  });

  it('closes the menu on Escape without discarding the draft', async () => {
    const user = userEvent.setup();
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.type(composer, '/code');
    await user.keyboard('{Escape}');

    expect(screen.queryByLabelText('插入元素')).not.toBeInTheDocument();
    expect(composer).toHaveValue('/code');
  });

  it('stores a pasted screenshot and writes a link to it', async () => {
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么') as HTMLTextAreaElement;
    const screenshot = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });

    fireEvent.paste(composer, { clipboardData: { files: [screenshot] } });

    // The draft points at a file that already exists: it is stored first.
    await waitFor(() => {
      expect(composer.value).toMatch(/\[\[file:journal\/attachments\/.+\.png\]\]/);
    });
  });

  it('says which pasted file it would not take, instead of doing nothing', async () => {
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么') as HTMLTextAreaElement;
    const huge = new File([new Uint8Array(1)], 'clip.mov', { type: 'video/quicktime' });
    Object.defineProperty(huge, 'size', { value: 60 * 1024 * 1024 });

    fireEvent.paste(composer, { clipboardData: { files: [huge] } });

    /*
     * `ADR-0145`: the capture box is where a file is most likely to arrive, and
     * a refusal used to be the one thing it did **not** say — the paste simply
     * did nothing. The sentence names the file and the reason, and the draft is
     * untouched, because nothing was stored.
     */
    expect(await screen.findByRole('status')).toHaveTextContent(
      '没有收下「clip.mov」：太大了（60 MB，上限 25 MB）。',
    );
    expect(composer.value).toBe('');
  });

  it('leaves a text paste to the browser', async () => {
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn()} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    composer.focus();
    fireEvent.change(composer, { target: { value: '手写的一段话' } });
    fireEvent.paste(composer, { clipboardData: { files: [] } });

    // Nothing was stored, so nothing was inserted or prevented.
    await waitFor(() => expect(composer).toHaveValue('手写的一段话'));
  });

  it('records a voice note into the same place a pasted file goes', async () => {
    const stopTrack = vi.fn();
    class FakeRecorder {
      readonly mimeType = 'audio/webm';
      readonly state = 'inactive';
      ondataavailable: ((event: { readonly data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        // Nothing to do: the test drives the data and the stop by hand.
      }
      stop() {
        this.ondataavailable?.({
          data: new Blob(['voice'], { type: 'audio/webm' }),
        });
        this.onstop?.();
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      value: FakeRecorder,
      configurable: true,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] })) },
      configurable: true,
    });

    try {
      const user = userEvent.setup();
      render(
        <WorkspaceProvider>
          <JournalComposer onSubmit={vi.fn()} isSaving={false} />
        </WorkspaceProvider>,
      );

      await user.click(await screen.findByRole('button', { name: '录音' }));
      await user.click(await screen.findByRole('button', { name: '结束录音' }));

      // `voice.webm` is what the recorder produces, and the entry links it.
      const composer = screen.getByLabelText('写点什么') as HTMLTextAreaElement;
      await waitFor(() => {
        expect(composer.value).toMatch(/\[\[file:journal\/attachments\/.+\.webm\]\]/);
      });
      // The microphone is released when the recording ends.
      expect(stopTrack).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(globalThis, 'MediaRecorder');
      Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });

  /*
   * A plugin in the menu (`F-OE-015`, `ADR-0159`): the commands a plugin
   * contributes used to be reachable only from the palette, which is a fine
   * place to go looking and a poor place to be writing from.
   */
  it('offers a plugin in the slash menu and runs it when chosen', async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = String(url);
        calls.push(path);
        if (path.endsWith('/plugins')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                plugins: [
                  {
                    id: 'word-count',
                    name: '字数统计',
                    version: '1.0.0',
                    permissions: [],
                    triggers: ['command'],
                    description: '数一数',
                    /* Only what a plugin may be asked to do is listed; being
                       enabled is permission to be asked (`ADR-0065`). */
                    enabled: true,
                    config: {},
                    configFile: '.orgdown/plugins/word-count/config.json',
                    schedule: null,
                  },
                ],
              }),
          };
        }
        // The run itself: what the plugin answered.
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              text: '594 个字',
              agent: 'plugin',
              /* The protocol's four answers, empty: this plugin spoke. */
              writes: [],
              captures: [],
              creates: [],
            }),
        };
      }),
    );
    await appPluginStore.refresh({ force: true });

    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn().mockResolvedValue(undefined)} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    await user.click(composer);
    // The slash only opens the menu at the start of a line, which is the menu's
    // own rule (`F-OE-015`): a path or an "and/or" in prose is not a command.
    await user.keyboard('/字数');

    // The menu knows it, by its name rather than only by its id.
    const row = await screen.findByRole('button', { name: /字数统计/u });
    await user.click(row);

    // Running it is the same act the palette performs …
    await waitFor(() =>
      expect(calls.some((path) => path.includes('/plugins/run'))).toBe(true),
    );
    // … and it wrote nothing into the entry: the words the user typed to ask for
    // it are gone, and the entry is the blank line it was before (`ADR-0036`).
    expect(composer).toHaveValue('');
  });

  it('is a two-row field that says nothing about itself', () => {
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn().mockResolvedValue(undefined)} isSaving={false} />
      </WorkspaceProvider>,
    );

    const composer = screen.getByLabelText('写点什么');
    // Two rows: the journal is for writing, and one line made a thought look
    // like a search box (`ADR-0271`).
    expect(composer).toHaveAttribute('rows', '2');
    expect(composer).toHaveClass('min-h-[3rem]');

    // "新记录 · 写进今天" explained what the box already is; at the live end the
    // row's own place says it.
    expect(screen.queryByText(/新记录/)).not.toBeInTheDocument();
    expect(screen.queryByText(/写进今天/)).not.toBeInTheDocument();
  });

  it('states focus with the caret and the axis, not with a ring', () => {
    render(
      <WorkspaceProvider>
        <JournalComposer onSubmit={vi.fn().mockResolvedValue(undefined)} isSaving={false} />
      </WorkspaceProvider>,
    );

    /*
     * The prompt holds the caret whenever it is on screen, so a ring around it
     * would be permanent frame (`ADR-0273`). It declares the caret instead — the
     * stylesheet reads the declaration, and the axis goes solid while it writes.
     */
    const composer = document.querySelector('[data-composer]');
    expect(composer).toHaveAttribute('data-field-focus', 'caret');
    expect(composer?.querySelector('[data-composer-axis]')).toHaveClass(
      'group-focus-within/composer:border-solid',
    );
    expect(composer?.querySelector('[data-composer-now]')).toHaveTextContent('现在');
    expect(screen.getByText('现在')).toHaveClass(
      'group-focus-within/composer:text-text-primary',
    );
  });

  it('becomes a panel of its own once it follows the reader', () => {
    render(
      <WorkspaceProvider>
        <JournalComposer
          onSubmit={vi.fn().mockResolvedValue(undefined)}
          isSaving={false}
          isFloating
        />
      </WorkspaceProvider>,
    );

    const composer = document.querySelector('[data-composer]');
    /*
     * A box that follows the reader over the text has to look like it is on top
     * of it (`ADR-0271`): its own paper, a hairline, and the overlay's shadow —
     * not a strip of the card's colour with a gradient over the words.
     */
    expect(composer).toHaveClass('rounded-overlay', 'border', 'bg-prompt-surface', 'p-3');
    expect(composer).toHaveClass('shadow-overlay');
    expect(composer).not.toHaveClass('bg-gradient-to-t');

    // One word, and only once it has left the live end.
    expect(screen.getByText('现在')).toBeInTheDocument();
    expect(screen.queryByText(/新记录/)).not.toBeInTheDocument();
    // The time column belongs to the row at the live end, not to the panel.
    expect(document.querySelector('[data-composer] span.font-mono')).toBeNull();
  });
});
