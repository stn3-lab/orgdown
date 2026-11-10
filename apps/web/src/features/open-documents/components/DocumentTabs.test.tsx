import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  OpenDocumentsContext,
  type OpenDocumentsHost,
} from '../store/open-documents-context';
import DocumentTabs from './DocumentTabs';

const renderStrip = (
  host: Partial<OpenDocumentsHost> = {},
  onClosed = vi.fn(),
  path = '/notes/写作',
) => {
  const value: OpenDocumentsHost = {
    tabs: ['读书', '写作'],
    active: '写作',
    pinned: [],
    recentlyClosed: [],
    remember: vi.fn(),
    close: vi.fn(() => '读书'),
    togglePin: vi.fn(),
    move: vi.fn(),
    closeOthers: vi.fn(() => null),
    closeAll: vi.fn(() => null),
    reopenClosed: vi.fn(() => null),
    rename: vi.fn(),
    forget: vi.fn(),
    ...host,
  };
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <OpenDocumentsContext.Provider value={value}>
        <DocumentTabs onClosed={onClosed} />
      </OpenDocumentsContext.Provider>
    </MemoryRouter>,
  );
  return { onClosed, value, ...view };
};

const strip = (): HTMLElement => screen.getByRole('navigation', { name: '窗口标签' });

const noteRows = (): readonly HTMLElement[] =>
  Array.from(strip().querySelectorAll<HTMLElement>('[data-document-tab]'));

const noteLinks = (): readonly HTMLElement[] =>
  noteRows().flatMap((row) => Array.from(row.querySelectorAll<HTMLElement>('a')));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the open-document strip', () => {
  it('draws the open notes and marks the note the address shows', () => {
    renderStrip();

    const nav = strip();
    expect(noteLinks().map((link) => link.textContent)).toEqual(['读书', '写作']);
    expect(within(nav).getByRole('link', { name: '写作' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: '读书' })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: '读书' })).toHaveAttribute(
      'href',
      '/notes/%E8%AF%BB%E4%B9%A6',
    );
    for (const label of ['文稿', '待办']) {
      expect(within(nav).queryByRole('link', { name: label })).not.toBeInTheDocument();
    }
  });

  it('marks no tab when a system page is showing', () => {
    renderStrip({ tabs: ['读书'], active: '读书' }, undefined, '/timeline');

    expect(screen.getByRole('link', { name: '读书' })).not.toHaveAttribute('aria-current');
  });

  it('marks the tab of the document being read, whichever way it is read', () => {
    renderStrip(undefined, undefined, '/notes/%E5%86%99%E4%BD%9C?view=canvas');

    // `?view=canvas` is the same document as a board, so the tab is current
    // there too. The query says how, not where (`ADR-0292`).
    expect(screen.getByRole('link', { name: '写作' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '读书' })).not.toHaveAttribute('aria-current');
  });

  it('uses the same selected pill as the rest of the window', () => {
    renderStrip();

    const activeRow = screen.getByRole('link', { name: '写作' }).closest('li') as HTMLElement;
    const restRow = screen.getByRole('link', { name: '读书' }).closest('li') as HTMLElement;

    expect(activeRow.className).toContain('bg-bg-active-pill');
    expect(restRow.className.split(/\s+/u)).not.toContain('bg-bg-active-pill');
    expect(restRow.className).toContain('hover:bg-bg-active-pill');
    expect(activeRow.className.split(/\s+/u)).not.toContain('font-medium');
    expect(screen.getByRole('link', { name: '写作' })).not.toHaveClass('bg-panel-strong');

    // The note controls are 24px targets, painted only for the current tab or
    // under the pointer.
    expect(screen.getByRole('button', { name: '关闭标签：写作' })).toHaveClass('size-6');
    expect(screen.getByRole('button', { name: '固定：写作' })).toHaveClass('size-6');
  });

  it('draws no note row when no document is open', () => {
    renderStrip({ tabs: [], active: null }, undefined, '/notes');

    expect(noteRows()).toHaveLength(0);
  });

  it('keeps a single open document in the strip', () => {
    renderStrip({ tabs: ['写作'], active: '写作' });

    expect(noteLinks().map((link) => link.textContent)).toEqual(['写作']);
    expect(screen.getByRole('link', { name: '写作' })).toHaveAttribute('aria-current', 'page');
  });

  it('closes a tab and says which one came forward', async () => {
    const user = userEvent.setup();
    const { onClosed } = renderStrip();

    await user.click(screen.getByRole('button', { name: '关闭标签：写作' }));

    // The tab that came forward is what the caller lands on (`useTabLanding`).
    expect(onClosed).toHaveBeenCalledWith('读书');
  });

  it('draws the pinned notes first, in the order they were pinned', () => {
    renderStrip({
      tabs: ['甲', '乙', '丙'],
      active: '甲',
      pinned: ['丙', '甲'],
    });

    /*
     * Two orders rather than one sort (`US-OE-005.8`): the pinned group is what
     * the reader chose, and the rest is the order they opened things in.
     */
    expect(noteLinks().map((link) => link.textContent)).toEqual(['丙', '甲', '乙']);
    expect(strip().querySelectorAll('[aria-hidden="true"].w-px')).toHaveLength(1);
  });

  it('pins a note from its own tab, and unpins it again', async () => {
    const user = userEvent.setup();
    const togglePin = vi.fn();
    const { rerender } = renderStrip({ togglePin });

    // Invisible until the tab is asked for, so a strip of nine names is still a
    // strip of nine names.
    const pin = screen.getByRole('button', { name: '固定：读书' });
    expect(pin).toHaveAttribute('aria-pressed', 'false');
    await user.click(pin);
    expect(togglePin).toHaveBeenCalledWith('读书');

    const value: OpenDocumentsHost = {
      tabs: ['读书', '写作'],
      active: '写作',
      pinned: ['读书'],
      recentlyClosed: [],
      remember: vi.fn(),
      close: vi.fn(() => '读书'),
      togglePin,
      move: vi.fn(),
      closeOthers: vi.fn(() => null),
      closeAll: vi.fn(() => null),
      reopenClosed: vi.fn(() => null),
      rename: vi.fn(),
      forget: vi.fn(),
    };
    rerender(
      <MemoryRouter>
        <OpenDocumentsContext.Provider value={value}>
          <DocumentTabs onClosed={vi.fn()} />
        </OpenDocumentsContext.Provider>
      </MemoryRouter>,
    );

    const unpin = screen.getByRole('button', { name: '取消固定：读书' });
    expect(unpin).toHaveAttribute('aria-pressed', 'true');
    await user.click(unpin);
    expect(togglePin).toHaveBeenLastCalledWith('读书');
  });

  it('closes a note with a middle click', () => {
    const onClosed = vi.fn();
    renderStrip(undefined, onClosed);

    fireEvent(
      screen.getByRole('link', { name: '读书' }),
      new MouseEvent('auxclick', { bubbles: true, button: 1 }),
    );
    expect(onClosed).toHaveBeenCalledWith('读书');
  });

  it('moves a tab to the place it was dropped on', () => {
    const move = vi.fn();
    renderStrip({ tabs: ['甲', '乙', '丙'], active: '甲', move });
    const rowOf = (name: string): HTMLElement =>
      within(strip()).getByRole('link', { name }).closest('li') as HTMLElement;
    /*
     * jsdom measures nothing, so the row states its own box: which half of the
     * tab the pointer is on decides which side the dragged tab lands on.
     */
    const row = rowOf('丙');
    row.getBoundingClientRect = () =>
      ({ left: 0, width: 100, right: 100, top: 0, bottom: 20, height: 20, x: 0, y: 0 }) as DOMRect;

    fireEvent.dragStart(rowOf('甲'));
    fireEvent(row, new MouseEvent('dragover', { bubbles: true, clientX: 80 }));
    fireEvent(row, new MouseEvent('drop', { bubbles: true, clientX: 80 }));

    expect(move).toHaveBeenCalledWith('甲', { slug: '丙', after: true });
  });

  it('says which side of a tab the dragged one will land on', () => {
    renderStrip({ tabs: ['甲', '乙'], active: '甲' });
    const rowOf = (name: string): HTMLElement =>
      within(strip()).getByRole('link', { name }).closest('li') as HTMLElement;
    const row = rowOf('乙');
    row.getBoundingClientRect = () =>
      ({ left: 0, width: 100, right: 100, top: 0, bottom: 20, height: 20, x: 0, y: 0 }) as DOMRect;

    // Nothing is drawn until a drag is in flight: an indicator at rest would be
    // a line between two tabs that means nothing.
    expect(row.querySelector('span[aria-hidden="true"].bg-brand-primary')).toBeNull();

    fireEvent.dragStart(rowOf('甲'));
    fireEvent(row, new MouseEvent('dragover', { bubbles: true, clientX: 80 }));

    const indicator = row.querySelector('span[aria-hidden="true"].bg-brand-primary');
    expect(indicator?.className).toContain('-right-0.5');

    fireEvent(row, new MouseEvent('dragover', { bubbles: true, clientX: 20 }));
    expect(
      row.querySelector('span[aria-hidden="true"].bg-brand-primary')?.className,
    ).toContain('-left-0.5');
  });

  it('stands for a note a block can be carried to', () => {
    renderStrip({ tabs: ['读书', '写作'], active: '读书' });
    const rowOf = (name: string): HTMLElement =>
      within(strip()).getByRole('link', { name }).closest('li') as HTMLElement;

    /*
     * The tab says which note it is, in the one vocabulary the editor's own
     * drag understands (`F-CI-003` US4, `ADR-0111`).
     */
    expect(rowOf('写作')).toHaveAttribute('data-org-note-drop', '写作');
    expect(rowOf('写作').className).toContain('data-org-note-drop-over');
    /*
     * The tab also says *what* the drop would do: the dashed ring for a copy
     * lives here because the pointer is held by the drag handle.
     */
    expect(rowOf('写作').className).toContain("data-org-note-drop-over='move'");
    expect(rowOf('写作').className).toContain("data-org-note-drop-over='copy'");
    expect(rowOf('写作').className).toContain('outline-dashed');
  });

  it('keeps twenty titles on one line and exposes controls when the row overflows', async () => {
    const user = userEvent.setup();
    const tabs = Array.from({ length: 20 }, (_, index) => `文稿 ${String(index + 1)}`);
    renderStrip({ tabs, active: tabs[19] as string }, undefined, '/notes/%E6%96%87%E7%A8%BF%2020');

    expect(noteRows()).toHaveLength(20);
    const scroller = strip().querySelector('[data-document-tab-scroll]') as HTMLElement;
    expect(scroller).toHaveClass('overflow-x-auto');
    expect(screen.getByRole('link', { name: '文稿 20' })).toHaveClass('min-w-0');
    expect(screen.getByRole('link', { name: '文稿 20' }).querySelector('span')).toHaveClass(
      'truncate',
    );

    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 900 });
    fireEvent.scroll(scroller);

    const forward = await screen.findByRole('button', { name: '向右滚动文稿标签' });
    expect(screen.queryByRole('button', { name: '向左滚动文稿标签' })).not.toBeInTheDocument();
    expect(forward).toHaveClass('absolute', 'right-0');
    expect(forward).not.toHaveClass('bg-gradient-to-l');
    expect(scroller.style.maskImage).toContain('linear-gradient(to left');
    const scrollBy = vi.fn();
    Object.defineProperty(scroller, 'scrollBy', {
      configurable: true,
      value: scrollBy,
    });
    await user.click(forward);
    expect(scrollBy).toHaveBeenCalledWith({ left: 210, behavior: 'smooth' });

    scroller.scrollLeft = 200;
    fireEvent.scroll(scroller);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '向左滚动文稿标签' })).toBeInTheDocument(),
    );
  });

  it('keeps a stable way back when the active tab sits at the right edge', async () => {
    const user = userEvent.setup();
    const tabs = Array.from({ length: 20 }, (_, index) => `文稿 ${String(index + 1)}`);
    renderStrip({ tabs, active: tabs[19] as string }, undefined, '/notes/%E6%96%87%E7%A8%BF%2020');

    const scroller = strip().querySelector('[data-document-tab-scroll]') as HTMLElement;
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 900 });
    scroller.scrollLeft = 600;
    fireEvent.scroll(scroller);

    const backward = screen.getByRole('button', { name: '向左滚动文稿标签' });
    expect(backward).toHaveClass('absolute', 'left-0');
    expect(backward).not.toHaveClass('bg-gradient-to-r');
    expect(backward).toBeEnabled();
    expect(screen.queryByRole('button', { name: '向右滚动文稿标签' })).not.toBeInTheDocument();

    const scrollBy = vi.fn();
    Object.defineProperty(scroller, 'scrollBy', {
      configurable: true,
      value: scrollBy,
    });
    await user.click(backward);
    expect(scrollBy).toHaveBeenCalledWith({ left: -210, behavior: 'smooth' });

    scroller.scrollLeft = 200;
    fireEvent.scroll(scroller);
    expect(screen.getByRole('button', { name: '向左滚动文稿标签' })).toBe(backward);
    expect(screen.getByRole('button', { name: '向右滚动文稿标签' })).not.toHaveClass(
      'bg-gradient-to-l',
    );
    expect(scroller.style.maskImage).toContain('calc(100% - 1.75rem)');
  });

  it('brings the active tab into view inside its own scroll row', () => {
    renderStrip({ tabs: ['甲', '乙', '丙'], active: '丙' }, undefined, '/notes/%E4%B8%99');
    const scroller = strip().querySelector('[data-document-tab-scroll]') as HTMLElement;
    const active = screen.getByRole('link', { name: '丙' });

    scroller.scrollLeft = 0;
    scroller.getBoundingClientRect = () =>
      ({ left: 0, right: 300, top: 0, bottom: 32, width: 300, height: 32, x: 0, y: 0 }) as DOMRect;
    active.getBoundingClientRect = () =>
      ({
        left: 400,
        right: 500,
        top: 0,
        bottom: 32,
        width: 100,
        height: 32,
        x: 400,
        y: 0,
      }) as DOMRect;

    fireEvent(window, new Event('resize'));

    expect(scroller.scrollLeft).toBe(204);
  });
});
