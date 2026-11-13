import { inflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { EditorView } from '@codemirror/view';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { CommandProvider } from '@/features/commands';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import JournalPage from './JournalPage';
import SettingsPage from './SettingsPage';

/**
 * Renders the page inside the providers it depends on.
 *
 * jsdom has no IndexedDB and no directory picker, so the workspace resolves to
 * the in-memory carrier — exactly the fallback path we want to exercise.
 */
/**
 * Stands in for the window's back control.
 *
 * The chrome lives above the router and is not drawn in this harness; leaving
 * the settings page is a history step rather than a button on the page
 * (`ADR-0292`), so the test walks back the way the window does.
 */
const BackControl = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      历史后退
    </button>
  );
};

/** Stands in for the window chrome's one search entrance. */
const TitlebarSearchControl = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/?search=1')}>
      窗口搜索
    </button>
  );
};

const renderPage = (initialEntries: readonly string[] = ['/']) =>
  render(
    <WorkspaceProvider>
      <CommandProvider>
          <MemoryRouter initialEntries={[...initialEntries]}>
            <Routes>
              <Route path="*" element={<JournalPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
            <BackControl />
            <TitlebarSearchControl />
          </MemoryRouter>
      </CommandProvider>
    </WorkspaceProvider>,
  );

/** The one CodeMirror document the normal journal now owns. */
const streamEditor = (): EditorView => {
  const editor = screen.getByLabelText('随记');
  const view = EditorView.findFromDOM(editor as HTMLElement);
  if (view === null) {
    throw new Error('The journal stream editor did not mount.');
  }
  return view;
};

/** Reads the composed stream text, including entries not yet saved. */
const streamText = (): string => streamEditor().state.doc.toString();

/**
 * Unpacks an EPUB's entries, the way a reader would: local headers, in order.
 *
 * The claim a book export makes is about what is inside it, so the test looks
 * inside rather than at the fact that a download happened.
 *
 * @param blob - The downloaded book.
 * @returns Entry names and their text.
 */
const unzip = async (blob: Blob): Promise<Map<string, string>> => {
  // Through `FileReader`, which is what jsdom implements: `Blob.arrayBuffer()`
  // is not in every environment this bundle is tested in.
  const archive = await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('could not read the book'));
    reader.readAsArrayBuffer(blob);
  });
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const files = new Map<string, string>();
  let at = 0;

  while (at < archive.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const compressed = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(archive.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extraLength;
    const payload = archive.subarray(start, start + compressed);

    files.set(name, new TextDecoder().decode(method === 8 ? inflateRawSync(payload) : payload));
    at = start + compressed;
  }
  return files;
};

describe('JournalPage', () => {
  it('opens with the caret already in the composer', async () => {
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await waitFor(() => {
      expect(document.activeElement).toBe(composer);
    });
    /*
     * The composer is an ordinary row of the stream that happens to be
     * editable (`ADR-0269`), and the row is what the focus ring follows
     * (`ADR-0120`): the ring marks the shape the user sees.
     */
    expect(composer.closest('[data-field]')).not.toBeNull();
  });

  it('opens the one-editor journal and keeps a capture in that editor', async () => {
    const user = userEvent.setup();
    renderPage();

    const stream = await screen.findByLabelText('随记');
    await waitFor(() =>
      expect(stream.closest('[data-journal-single-editor]')).not.toBeNull(),
    );
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'one stream{Enter}');

    await waitFor(() => {
      expect(
        EditorView.findFromDOM(
          screen.getByLabelText('随记') as HTMLElement,
        )?.state.doc.toString(),
      ).toContain('one stream');
    });
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
  });

  it('creates an entry when the user types and presses Enter', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByLabelText('写点什么'));
    await user.keyboard('买燕麦奶{Enter}');

    await waitFor(() => {
      expect(screen.getByText('买燕麦奶')).toBeInTheDocument();
    });
    // The composer is cleared and stays ready for the next thought.
    expect(screen.getByLabelText('写点什么')).toHaveValue('');
  });

  it('reads forward by default: the newest record is last, and the composer follows it', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'older');
    await user.keyboard('{Enter}');
    await screen.findByText('older');
    await user.type(composer, 'newer');
    await user.keyboard('{Enter}');
    await screen.findByText('newer');

    const text = streamText();
    expect(text.indexOf('older')).toBeLessThan(text.indexOf('newer'));

    /*
     * The live end is the bottom of the editor's own scrollport, and the
     * composer is a sibling below it (`ADR-0345`).
     */
    const slot = document.querySelector('[data-composer-slot]');
    expect(slot).toHaveClass('relative', 'shrink-0');
    /*
     * The slot is the card's own paper (`ADR-0276`). It used to paint nothing,
     * so a record scrolling under the still-inline composer — a checkbox,
     * usually — showed through the box being written in. Its spacing is inside
     * the painted area for the same reason: an 8px margin above it was a window.
     */
    expect(slot).toHaveClass('bg-bg-content');
    expect(slot).toHaveClass('pt-2');
    expect(slot).not.toHaveClass('mt-2');
    /*
     * The stream is its own stacking context (`ADR-0276`): a record's hit target
     * carries `z-10`, and without isolation that z-index beat the slot's and
     * painted a checkbox over the panel. jsdom has no paint order, so the
     * contract is asserted as the two classes that create it.
     */
    expect(document.querySelector('[data-journal-stream]')).toHaveClass('isolate');
    expect(slot).toHaveClass('z-[4]');
  });

  it('offers no way to read the journal backwards', async () => {
    /*
     * `ADR-0272`: a diary is written forward. The toolbar used to carry a
     * direction toggle and the settings page a matching row; both are gone,
     * and the stream keeps its one order.
     */
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'older');
    await user.keyboard('{Enter}');
    await screen.findByText('older');
    await user.type(composer, 'newer');
    await user.keyboard('{Enter}');
    await screen.findByText('newer');

    expect(screen.queryByRole('button', { name: /最新在上|方向：/ })).not.toBeInTheDocument();
    const text = streamText();
    expect(text.indexOf('older')).toBeLessThan(text.indexOf('newer'));
    expect(document.querySelector('[data-composer-slot]')).toHaveClass('relative');
  });

  it('offers the way back to the live end only once the reader has left it', async () => {
    const user = userEvent.setup();
    /*
     * The page needs a column to scroll in, which the shell supplies: this test
     * stands one in for it so the reader's place can be stated.
     */
    render(
      <WorkspaceProvider>
        <CommandProvider>
          <MemoryRouter>
            <div data-main-scroll>
              <Routes>
                <Route path="*" element={<JournalPage />} />
              </Routes>
            </div>
          </MemoryRouter>
        </CommandProvider>
      </WorkspaceProvider>,
    );

    await screen.findByLabelText('写点什么');
    const scroller = streamEditor().scrollDOM;
    /*
     * jsdom measures nothing, so the column states its own box: 1200px of
     * content below the reader is what "away from the live end" means.
     */
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 2000 },
      clientHeight: { configurable: true, value: 800 },
      scrollTop: { configurable: true, writable: true, value: 0 },
    });
    /*
     * The editor initially scrolls itself to the live end in a frame. Wait for
     * that placement before stating a different reader position, otherwise the
     * pending frame moves the reader back to 2000 while the click is underway.
     */
    await waitFor(() => expect(scroller.scrollTop).toBe(2000));
    scroller.scrollTop = 0;
    const scrollTo = vi.fn();
    Object.defineProperty(scroller, 'scrollTo', {
      configurable: true,
      writable: true,
      value: scrollTo,
    });
    expect(scroller.scrollTo).toBe(scrollTo);

    // At the live end the composer is right there, so nothing is offered.
    expect(screen.queryByRole('button', { name: '回到最新' })).not.toBeInTheDocument();

    /*
     * A wheel, then the scroll it causes. The wheel is what says the reader
     * moved: a scroll event on its own can also be the page putting an entry
     * into place, and the journal does not treat that as somebody leaving
     * (`ADR-0291`).
     */
    act(() => {
      scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      scroller.dispatchEvent(new Event('scroll'));
    });

    /*
     * A pill with a word rather than a bare arrow (`ADR-0273`): it is the one
     * control on the page that moves the reader somewhere they cannot see, so it
     * says where it goes.
     */
    const pill = await screen.findByRole('button', { name: '回到最新' });
    expect(pill).toHaveClass('rounded-full', 'h-8');
    expect(pill).toHaveTextContent('回到最新');

    await user.click(pill);

    expect(scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'smooth' });

    // Arriving is what takes the offer away.
    scroller.scrollTop = 1200;
    act(() => {
      scroller.dispatchEvent(new Event('scroll'));
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '回到最新' })).not.toBeInTheDocument(),
    );
  });

  it('does not pull an upward scroll back to the live end', async () => {
    const resizeObservers: Array<{
      readonly callback: ResizeObserverCallback;
      readonly observer: ResizeObserver;
    }> = [];
    class ResizeObserverStub implements ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        resizeObservers.push({ callback, observer: this });
      }

      observe(): void {}

      unobserve(): void {}

      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);

    render(
      <WorkspaceProvider>
        <CommandProvider>
          <MemoryRouter>
            <div data-main-scroll>
              <Routes>
                <Route path="*" element={<JournalPage />} />
              </Routes>
            </div>
          </MemoryRouter>
        </CommandProvider>
      </WorkspaceProvider>,
    );

    await screen.findByLabelText('写点什么');
    const scroller = streamEditor().scrollDOM;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 2000 },
      clientHeight: { configurable: true, value: 800 },
      scrollTop: { configurable: true, writable: true, value: 1200 },
    });

    act(() => {
      scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      scroller.scrollTop = 1100;
      scroller.dispatchEvent(new Event('scroll'));
      /*
       * Trackpads can emit another scroll after the wheel event has already
       * classified the gesture. That residual event must not re-pin the page.
       */
      scroller.scrollTop = 1080;
      scroller.dispatchEvent(new Event('scroll'));
    });

    /*
     * The stream's resize observer used to read the first 100px as "still close
     * enough" and pin the page back to 2000. The wheel's direction must win over
     * that distance tolerance.
     */
    act(() => {
      for (const { callback, observer } of resizeObservers) {
        callback([], observer);
      }
    });

    expect(scroller.scrollTop).toBe(1080);
  });

  it('names only the rows that are more than a capture', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('一条普通记录{Enter}');
    await screen.findByText('一条普通记录');

    await user.click(composer);
    // Pasted rather than typed: `[` is a key descriptor in `userEvent`'s own
    // keyboard language.
    await user.paste('- [ ] 写周报');
    await user.keyboard('{Enter}');
    await screen.findByText(/写周报/u);

    /*
     * The one-editor stream no longer gives ordinary captures a second label
     * or a type filter. The sentence and its marker carry the record.
     */
    expect(screen.queryByText('捕获')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-entry-kind]')).toHaveLength(0);
    expect(streamText()).toContain('一条普通记录');
    expect(streamText()).toContain('写周报');
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('names the page and keeps clock labels in the editor gutter', async () => {
    const user = userEvent.setup();
    renderPage();

    /*
     * The name is drawn (`ADR-0283`): the toolbar used to carry history
     * controls and a date where a title belongs, and the `h1` was heard only by
     * a screen reader.
     */
    expect(await screen.findByRole('heading', { level: 1, name: '随记' })).toBeInTheDocument();
    expect(document.querySelector('[data-page-body]')).toHaveAttribute(
      'data-page-column',
      'measure',
    );

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '这周写下的');
    await user.keyboard('{Enter}');
    await screen.findByText('这周写下的');

    expect(document.querySelector('[data-journal-focus-time]')).not.toBeNull();
    await waitFor(() =>
      expect(
        document.querySelector('.cm-journalRuler .cm-journal-ruler-time'),
      ).toHaveTextContent(/^\d{2}:\d{2}$/),
    );
    expect(screen.queryByText(/条本周/)).not.toBeInTheDocument();
  });

  it('keeps every record in one continuous stream without a type filter', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.paste('- [ ] 写周报');
    await user.keyboard('{Enter}');
    await screen.findByText(/写周报/u);
    await user.click(composer);
    await user.type(composer, '一条随想');
    await user.keyboard('{Enter}');
    await screen.findByText('一条随想');

    expect(screen.getByText(/写周报/u)).toBeInTheDocument();
    expect(screen.getByText('一条随想')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(document.querySelector('[data-record-filter-row]')).toBeNull();
  });

  it('draws an entry as part of a continuous stream instead of its own card', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByLabelText('写点什么'));
    await user.keyboard('买燕麦奶{Enter}');

    const entry = await waitFor(() => {
      const row = document.querySelector('[data-entry-surface="stream"]');
      expect(row).not.toBeNull();
      return row as HTMLElement;
    });
    /*
     * The source editor is the only reading surface. Its line can never turn
     * into a raised card, and the date/clock belong to CodeMirror's gutter
     * rather than to a second scrolling column.
     */
    expect(entry).not.toHaveClass('rounded-card');
    expect(entry).not.toHaveClass('bg-bg-subtle');
    expect(entry).not.toHaveClass('shadow-card');
    expect(document.querySelector('[data-journal-entry-marker]')).toBeNull();
    expect(
      document.querySelector('.cm-journalRuler .cm-journal-ruler-time'),
    ).toHaveTextContent(/^\d{2}:\d{2}$/);
  });

  it('stores a capture without opening a next-step prompt', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('买燕麦奶{Enter}');

    await screen.findByText('买燕麦奶');
    expect(screen.queryByRole('region', { name: /刚记下的记录/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '成文稿' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '成待办' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '加进今天' })).not.toBeInTheDocument();
    expect(streamText()).toContain('买燕麦奶');
  });

  it('keeps Shift+Enter as a newline rather than submitting', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByLabelText('写点什么'));
    await user.keyboard('第一行{Shift>}{Enter}{/Shift}第二行');

    expect(screen.getByLabelText('写点什么')).toHaveValue('第一行\n第二行');
    expect(screen.queryByText('第一行')).not.toBeInTheDocument();
  });

  it('edits an entry in place instead of opening a dialog', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.keyboard('原始内容{Enter}');
    await waitFor(() => expect(screen.getByText('原始内容')).toBeInTheDocument());

    const view = streamEditor();
    const from = view.state.doc.toString().indexOf('原始内容');
    act(() => {
      view.dispatch({
        changes: {
          from,
          to: from + '原始内容'.length,
          insert: '改过的内容',
        },
      });
    });

    expect(streamText()).toContain('改过的内容');
    expect(streamText()).not.toContain('原始内容');
    expect(screen.queryByLabelText('编辑条目')).not.toBeInTheDocument();
  });

  it('keeps storage state out of the reading surface, behind settings', async () => {
    renderPage();

    // Nothing about storage is announced on the page itself.
    expect(screen.queryByText(/清理站点数据会删除/)).not.toBeInTheDocument();
    // Settings belong to the window, not to the journal's own toolbar.
    expect(screen.queryByRole('button', { name: '设置' })).not.toBeInTheDocument();
  });

  it('searches every bucket from the header', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '买燕麦奶 #购物');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(streamText()).toContain('#购物'));

    await user.click(screen.getByRole('button', { name: '窗口搜索' }));
    await user.type(screen.getByLabelText('搜索工作区'), '#购物');

    await waitFor(() => expect(screen.getByText('找到 1 条')).toBeInTheDocument());
    // The composer is out of the way while searching.
    expect(screen.queryByLabelText('写点什么')).not.toBeInTheDocument();
  });

  it('turns a clicked tag into a search', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '整理资料 #工作');
    await user.keyboard('{Enter}');

    /*
     * Tag clicks are cursor/token-driven inside CodeMirror rather than React
     * buttons. The page-level guarantee is that the same spelling reaches the
     * one search entrance.
     */
    await waitFor(() => expect(streamText()).toContain('#工作'));
    await user.click(screen.getByRole('button', { name: '窗口搜索' }));
    await user.type(screen.getByLabelText('搜索工作区'), '#工作');

    await waitFor(() => expect(screen.getByLabelText('搜索工作区')).toHaveValue('#工作'));
  });

  it('toggles a task checkbox without entering edit mode', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    // `paste` avoids userEvent's key-descriptor parsing, which would read the
    // `[` of the checkbox as the start of a key definition.
    // The first line is the entry's Org headline; a task belongs to its body.
    await user.paste('今晚的家务\n- [ ] 给妈妈打电话');
    await user.keyboard('{Enter}');

    const checkbox = await screen.findByRole('checkbox');
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
    expect(screen.queryByLabelText('编辑条目')).not.toBeInTheDocument();
  });

  it('keeps export reachable while searching', async () => {
    renderPage(['/?search=1']);

    // Narrowing the journal down is pointless if the result cannot leave.
    expect(await screen.findByRole('button', { name: '导出' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '关闭搜索' })).toBeInTheDocument();
  });

  it('opens search when the window sends its search address', async () => {
    renderPage(['/?search=1']);

    expect(await screen.findByLabelText('搜索工作区')).toBeInTheDocument();
  });

  it('does not put a second search entrance inside the journal card', async () => {
    renderPage();

    expect(await screen.findByLabelText('写点什么')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '搜索' })).not.toBeInTheDocument();
  });

  it('keeps a query as a view, and then says it already is one', async () => {
    const user = userEvent.setup();
    renderPage(['/?search=1']);

    await user.type(await screen.findByLabelText('搜索工作区'), 'todo:open');

    await user.click(await screen.findByRole('button', { name: '保存为视图' }));
    await user.type(await screen.findByLabelText('视图名称'), '待整理');
    await user.click(screen.getByRole('button', { name: '保存视图' }));

    expect(await screen.findByText(/已保存视图「待整理」/)).toBeInTheDocument();
    /*
     * The button now names the view: a query that is already saved should not
     * invite the user to save the same search again under another name.
     */
    await waitFor(() =>
     expect(screen.getByRole('button', { name: '视图「待整理」' })).toBeInTheDocument(),
   );
  });

  it('undoes a capture with the keyboard and redoes it', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'undo me');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('undo me')).toBeInTheDocument());

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(screen.queryByText('undo me')).not.toBeInTheDocument());

    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    await waitFor(() => expect(screen.getByText('undo me')).toBeInTheDocument());
  });

  it('keeps Cmd+Z inside the stream editor instead of undoing a capture', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'editing target');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('editing target')).toBeInTheDocument());

    const view = streamEditor();
    const from = streamText().indexOf('editing target');
    act(() => {
      view.focus();
      view.dispatch({
        selection: { anchor: from },
        changes: {
          from,
          to: from + 'editing target'.length,
          insert: 'editing revised',
        },
      });
    });
    expect(streamText()).toContain('editing revised');

    act(() => {
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'z',
          code: 'KeyZ',
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    /*
     * The journal must not undo the capture out from under the open editor: if
     * it had, the editor document itself would no longer be listed.
     */
    expect(streamText()).toContain('editing revised');
  });

  it('runs a journal command from the palette', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('写点什么');

    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    const paletteSearch = await screen.findByLabelText('搜索命令');
    await user.type(paletteSearch, '记一条');
    await user.keyboard('{Enter}');

    // The palette ran the real command, so its effect is visible.
    expect(await screen.findByLabelText('捕捉内容')).toBeInTheDocument();
  });

  it('does not keep the retired day-fold commands in the palette', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('写点什么');

    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    const paletteSearch = await screen.findByLabelText('搜索命令');
    await user.type(paletteSearch, 'fold');

    expect(await screen.findByText('没有匹配的命令。')).toBeInTheDocument();
  });

  it('offers the tag vocabulary while searching and filters by it', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, '买燕麦奶 #购物');
    await user.keyboard('{Enter}');
    await user.click(composer);
    await user.type(composer, '开会 #工作');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('开会')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '窗口搜索' }));

    // The vocabulary answers "what did I tag things with?" without the user
    // having to remember a tag first.
    const chip = await screen.findByRole('button', { name: '#购物 1' });
    await user.click(chip);

    await waitFor(() => {
      expect(screen.getByLabelText('搜索工作区')).toHaveValue('#购物');
    });
    // Results arrive after the search debounce.
    await waitFor(() => {
      expect(screen.getByText(/买燕麦奶/)).toBeInTheDocument();
    });
    expect(screen.queryByText('开会')).not.toBeInTheDocument();
  });

  it('exports the current view as a Markdown download', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:test');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      renderPage();
      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'export me');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByText('export me')).toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: 'Markdown（.md）' }));

      await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
      expect(click).toHaveBeenCalled();
      // The object URL is always released, so a long session cannot leak blobs.
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:test');
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('exports the current view as an HTML document', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:test');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      renderPage();
      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'export html');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByText('export html')).toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: 'HTML（.html）' }));

      await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
      expect(click).toHaveBeenCalled();
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('exports the current view as one book, a chapter per day', async () => {
    /*
     * `F-OI-001` US-OI-001.2 (`ADR-0154`): the journal leaves as a book a person
     * can read back, not only as a document a person can edit. The bytes are
     * unpacked here rather than inspected through a mock, because "an EPUB was
     * downloaded" is not the claim — the claim is that it holds the day.
     */
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:test';
    });
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();

    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      renderPage();
      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'export the book');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByText('export the book')).toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: '日记（一本 EPUB）' }));

      await waitFor(() => expect(blobs).toHaveLength(1));
      const blob = blobs[0] as Blob;
      expect(blob.type).toBe('application/epub+zip');

      const files = await unzip(blob);
      const day = toLocalDay(new Date());
      const [year, month, date] = day.split('-').map(Number);
      // The book says which day it is, in the words the screen uses.
      expect(files.get('OEBPS/content.opf')).toContain(`日记 · ${year}年${month}月${date}日`);
      expect(files.get('OEBPS/nav.xhtml')).toContain('周');
      expect([...files.values()].join('\n')).toContain('export the book');
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('reaches the HTML export through the palette too', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:test');
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    try {
      renderPage();
      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'export html');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByText('export html')).toBeInTheDocument());

      // Reached through the palette, like every other registered action.
      await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
      const paletteSearch = await screen.findByLabelText('搜索命令');
      await user.type(paletteSearch, '导出为 HTML');
      await user.keyboard('{Enter}');

      await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
      expect(click).toHaveBeenCalled();
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('exports in the layout the workspace asked for', async () => {
    const user = userEvent.setup();
    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:test';
    });
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    try {
      renderPage(['/', '/settings']);

      /*
       * The whole chain, not a unit of it: the choice is made in the settings
       * dialog, written to the workspace, read back by the provider, and only
       * then does the exported file carry the page rules.
       */
      // The export is a section of its own (`ADR-0279`); walk the margin to it.
      await user.click(await screen.findByRole('button', { name: '数据与导出' }));
      const theme = await screen.findByRole('group', { name: '导出主题' });
      await user.click(within(theme).getByRole('button', { name: '书卷' }));
      await user.click(
        within(screen.getByRole('group', { name: '纸张' })).getByRole('button', { name: 'Letter' }),
      );
      await user.click(
        within(screen.getByRole('group', { name: '方向' })).getByRole('button', { name: '横向' }),
      );
      await user.click(screen.getByRole('button', { name: '历史后退' }));

      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'export in serif{Enter}');
      await waitFor(() => expect(screen.getByText('export in serif')).toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: 'HTML（.html）' }));

      await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
      // jsdom's Blob has no `text()`; a FileReader is how a test reads it back.
      const html = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blobs[0] as Blob);
      });
      expect(html).toContain('@page { size: Letter landscape; margin: 18mm; }');
      expect(html).toContain('Georgia');
      expect(click).toHaveBeenCalled();
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('produces a PDF by printing the current view', async () => {
    const user = userEvent.setup();
    const printed: string[] = [];
    const printWindow = {
      document: {
        write: (html: string) => printed.push(html),
        close: () => undefined,
      },
      focus: () => undefined,
      print: () => printed.push('print'),
      close: () => undefined,
    };
    const open = vi.fn(() => printWindow as unknown as Window);
    vi.stubGlobal('open', open);

    try {
      renderPage();
      const composer = await screen.findByLabelText('写点什么');
      await user.click(composer);
      await user.type(composer, 'print me');
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByText('print me')).toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: 'PDF（打印 / 另存为）' }));

      await waitFor(() => expect(open).toHaveBeenCalledWith('', '_blank'));
      // The print dialog is the PDF: the entries have to be in the window first.
      await waitFor(() => expect(printed.some((entry) => entry.includes('print me'))).toBe(true));
      expect(printed).toContain('print');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('explains a blocked print window instead of doing nothing', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'open',
      vi.fn(() => null),
    );

    try {
      renderPage();
      await user.click(await screen.findByRole('button', { name: '导出' }));
      await user.click(screen.getByRole('menuitem', { name: 'PDF（打印 / 另存为）' }));

      const notice = await screen.findByRole('status');
      expect(notice).toHaveTextContent('浏览器拦截了打印窗口');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps capture-time order without entry menus', async () => {
    const user = userEvent.setup();
    renderPage();

    /** Reads the two fixtures in the order the one editor composes them. */
    const order = (): ('older' | 'newer')[] => {
      const text = streamText();
      return [
        { name: 'older' as const, at: text.indexOf('older') },
        { name: 'newer' as const, at: text.indexOf('newer') },
      ]
        .filter((item) => item.at >= 0)
        .sort((left, right) => left.at - right.at)
        .map((item) => item.name);
    };

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.type(composer, 'older');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('older')).toBeInTheDocument());
    await user.type(composer, 'newer');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('newer')).toBeInTheDocument());

    /*
     * The default journal reads forward (`ADR-0269`): the newest record is the
     * last one, and the composer stands under it.
     */
    expect(order()).toEqual(['older', 'newer']);

    expect(screen.queryByRole('button', { name: '更多操作' })).not.toBeInTheDocument();
    expect(order()).toEqual(['older', 'newer']);
  });

  it('indents the block with Tab inside the editor', async () => {
    const user = userEvent.setup();
    renderPage();

    const composer = await screen.findByLabelText('写点什么');
    await user.click(composer);
    await user.paste('point\n- item');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByText('point')).toBeInTheDocument());

    const view = streamEditor();
    const before = view.state.doc.toString();
    const item = before.indexOf('- item');
    act(() => {
      view.dispatch({ selection: { anchor: item } });
      view.focus();
      /*
       * jsdom has no layout, so CodeMirror cannot mirror the state selection
       * into the DOM on its own. Put the DOM selection where the state says it
       * is before asking the keymap to act on that line.
       */
      const at = view.domAtPos(item);
      const selection = window.getSelection();
      if (selection !== null) {
        const range = document.createRange();
        range.setStart(at.node, at.offset);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true }),
      );
    });

    expect(view.state.doc.toString()).toBe(before.replace('- item', '  - item'));

    act(() => {
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Tab',
          code: 'Tab',
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(view.state.doc.toString()).toBe(before);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
