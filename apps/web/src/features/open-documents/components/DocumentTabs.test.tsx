import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { OpenDocumentsContext, type OpenDocumentsHost } from '../store/open-documents-context';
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
  return { onClosed, value, rerender: view.rerender };
};

describe('the strip of open notes', () => {
  it('draws a tab per note, with the one in front marked', () => {
    renderStrip();

    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    expect(within(strip).getAllByRole('link')).toHaveLength(2);
    expect(within(strip).getByRole('link', { name: '写作' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(strip).getByRole('link', { name: '读书' })).not.toHaveAttribute('aria-current');
    // A note has an address, so a tab is a link rather than a button.
    expect(within(strip).getByRole('link', { name: '读书' })).toHaveAttribute(
      'href',
      '/notes/%E8%AF%BB%E4%B9%A6',
    );
  });

  it('marks no tab when the window is showing another place', () => {
    renderStrip(undefined, undefined, '/timeline');

    /*
     * The strip says what is open; the address says where the reader is
     * (`ADR-0292`). A tab left underlined while the timeline was on screen was
     * saying "you are here" about a place the reader was not.
     */
    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    for (const link of within(strip).getAllByRole('link')) {
      expect(link).not.toHaveAttribute('aria-current');
      expect((link.closest('li') as HTMLElement).className).toContain('border-transparent');
    }
  });

  it('marks the tab of the document being read, whichever way it is read', () => {
    renderStrip(undefined, undefined, '/notes/%E5%86%99%E4%BD%9C?view=canvas');

    // `?view=canvas` is the same document as a board, so the tab is current
    // there too — the query says how, not where (`ADR-0292`).
    const current = screen.getByRole('link', { name: '写作' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '读书' })).not.toHaveAttribute('aria-current');
  });

  it('is a ledger on the card edge, not a row of pills', () => {
    renderStrip();

    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    /*
     * The strip stands on the work card's top edge (`ADR-0270`). The open tab
     * paints the card's own colour so it covers the hairline under the strip,
     * which is what makes the tab and the page one sheet of paper.
     */
    expect(strip).toHaveAttribute('data-document-tabs');

    const activeRow = screen.getByRole('link', { name: '写作' }).closest('li') as HTMLElement;
    const restRow = screen.getByRole('link', { name: '读书' }).closest('li') as HTMLElement;
    // The open document is a 2px rule under its own name, not a filled pill:
    // the card is the surface, and a pill would be a second one on it.
    expect(activeRow.className).toContain('border-brand-primary');
    expect(activeRow.className).toContain('bg-bg-content');
    expect(restRow.className).toContain('border-transparent');
    expect(screen.getByRole('link', { name: '写作' }).className).not.toContain('bg-panel-strong');

    // 24px targets, in the layout for every tab and painted only for the open
    // one or under the pointer.
    expect(screen.getByRole('button', { name: '关闭标签：写作' })).toHaveClass('size-6');
    expect(screen.getByRole('button', { name: '固定：写作' })).toHaveClass('size-6');
  });

  it('draws nothing when nothing is open', () => {
    renderStrip({ tabs: [], active: null });

    // An empty strip is chrome that exists only to be ignored; the notes list
    // is what a window with no documents shows.
    expect(screen.queryByRole('navigation', { name: '打开的文稿' })).not.toBeInTheDocument();
  });

  it('closes a tab and says which one came forward', async () => {
    const user = userEvent.setup();
    const { onClosed } = renderStrip();

    await user.click(screen.getByRole('button', { name: '关闭标签：写作' }));

    // The tab that came forward is what the caller lands on (`useTabLanding`).
    expect(onClosed).toHaveBeenCalledWith('读书');
  });

  it('says so when the last tab is closed', async () => {
    const user = userEvent.setup();
    const { onClosed } = renderStrip({ tabs: ['读书'], active: '读书', close: vi.fn(() => null) });

    await user.click(screen.getByRole('button', { name: '关闭标签：读书' }));

    expect(onClosed).toHaveBeenCalledWith(null);
  });

  it('draws the pinned notes first, in the order they were pinned', () => {
    renderStrip({
      tabs: ['甲', '乙', '丙'],
      active: '甲',
      pinned: ['丙', '甲'],
    });

    /*
     * Two orders rather than one sort (`US-OE-005.8`): the pinned group is what
     * the reader chose, and the rest is the order they opened things in. The
     * strip says where the group ends, so the two do not read as one list.
     */
    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    expect(within(strip).getAllByRole('link').map((link) => link.textContent)).toEqual([
      '丙',
      '甲',
      '乙',
    ]);
    expect(strip.querySelector('[aria-hidden="true"].w-px')).not.toBeNull();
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

  it('moves a tab to the place it was dropped on', () => {
    const move = vi.fn();
    renderStrip({ tabs: ['甲', '乙', '丙'], active: '甲', move });
    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    /** The row a tab is drawn in, which is what a drag moves. */
    const rowOf = (name: string): HTMLElement =>
      within(strip).getByRole('link', { name }).closest('li') as HTMLElement;
    /*
     * jsdom measures nothing, so the row states its own box: a drag event is a
     * mouse event, and which *half* of the tab the pointer is on is what decides
     * which side of it the dragged tab lands on.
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
    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    const rowOf = (name: string): HTMLElement =>
      within(strip).getByRole('link', { name }).closest('li') as HTMLElement;
    const row = rowOf('乙');
    row.getBoundingClientRect = () =>
      ({ left: 0, width: 100, right: 100, top: 0, bottom: 20, height: 20, x: 0, y: 0 }) as DOMRect;

    // Nothing is drawn until a drag is in flight: an indicator at rest would be
    // a line between two tabs that means nothing.
    expect(strip.querySelector('.bg-brand-primary')).toBeNull();

    fireEvent.dragStart(rowOf('甲'));
    fireEvent(row, new MouseEvent('dragover', { bubbles: true, clientX: 80 }));

    const indicator = row.querySelector('span[aria-hidden="true"]');
    // The pointer is past the midpoint, so the tab lands on the far side of it.
    expect(indicator?.className).toContain('-right-0.5');

    // …and the near side when the pointer is on the other half of the tab.
    fireEvent(row, new MouseEvent('dragover', { bubbles: true, clientX: 20 }));
    expect(
      row.querySelector('span[aria-hidden="true"]')?.className,
    ).toContain('-left-0.5');
  });

  it('stands for a note a block can be carried to', () => {
    renderStrip({ tabs: ['读书', '写作'], active: '读书' });
    const strip = screen.getByRole('navigation', { name: '打开的文稿' });
    const rowOf = (name: string): HTMLElement =>
      within(strip).getByRole('link', { name }).closest('li') as HTMLElement;

    /*
     * The tab says which note it is, in the one vocabulary the editor's own
     * drag understands (`F-CI-003` US4, `ADR-0111`): the gesture asks the
     * document what is under the pointer, and this is the answer.
     */
    expect(rowOf('写作')).toHaveAttribute('data-org-note-drop', '写作');
    expect(rowOf('写作').className).toContain('data-org-note-drop-over');
    /*
     * The tab also says *what* the drop would do: the pointer cannot carry that
     * answer while the handle holds the pointer capture (`ADR-0112`), so the
     * dashed ring for a copy lives here.
     */
    expect(rowOf('写作').className).toContain("data-org-note-drop-over='move'");
    expect(rowOf('写作').className).toContain("data-org-note-drop-over='copy'");
    expect(rowOf('写作').className).toContain('outline-dashed');
  });
});
