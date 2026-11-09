import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import NoteOutline from './NoteOutline';
import { outlineOf, type OutlineEntry } from '../model/outline';

/** The outline of a document with three levels, and a second top-level section. */
const ENTRIES = outlineOf(
  [
    '* Summary',
    'prose',
    '** Detail',
    'more',
    '*** Deeper',
    'most',
    '* Sources',
    'links',
  ].join('\n'),
);

const renderOutline = (
  current: string | null = null,
  entries: readonly OutlineEntry[] = ENTRIES,
) => {
  const onOpen = vi.fn();
  render(<NoteOutline entries={entries} current={current} onOpen={onOpen} />);
  return { onOpen };
};

describe('the outline tree', () => {
  it('draws a row per section, in document order', () => {
    renderOutline();
    const rows = screen.getAllByRole('button');

    expect(rows.map((row) => row.textContent)).toEqual([
      'Summary',
      'Detail',
      'Deeper',
      'Sources',
    ]);
  });

  it('nests the sections written inside a section', () => {
    renderOutline();

    /*
     * The nesting is the drawing: a subsection is a row in a list inside its
     * parent's row, which is what puts it one step in and gives the indent
     * guide something to be drawn on (`ADR-0069`).
     */
    const detail = screen.getByRole('button', { name: 'Detail' });
    const deeper = screen.getByRole('button', { name: 'Deeper' });
    const summary = screen.getByRole('button', { name: 'Summary' });

    expect(summary.closest('ol')).toContainElement(detail);
    expect(deeper.closest('ol')).not.toBe(detail.closest('ol'));
    expect(detail.closest('li')).toContainElement(deeper);
  });

  it('says where the reader is, once', () => {
    renderOutline('deeper');

    const current = screen
      .getAllByRole('button')
      .filter((row) => row.getAttribute('aria-current') !== null);
    expect(current.map((row) => row.textContent)).toEqual(['Deeper']);
    // `location` — a place in this document — not `page`, which is the document.
    expect(current[0]).toHaveAttribute('aria-current', 'location');
  });

  it('keeps rail text on the navigation axis without moving it when active', () => {
    render(
      <NoteOutline
        entries={ENTRIES}
        current="summary"
        onOpen={() => undefined}
        variant="rail"
      />,
    );

    const active = screen.getByRole('button', { name: 'Summary' });
    const quiet = screen.getByRole('button', { name: 'Sources' });
    const tree = screen.getByRole('navigation', { name: '目录' }).firstElementChild;
    expect(active).toHaveClass(
      'bg-bg-nav-selected',
      'font-medium',
      'text-text-primary',
      'shadow-[inset_0_0_0_1px_var(--app-border-subtle)]',
    );
    expect(active).toHaveStyle({ paddingLeft: '32px' });
    expect(active.querySelector('[data-outline-current-node]')).toHaveStyle({ left: '9.5px' });
    expect(active).not.toHaveClass('border-l-2');
    expect(quiet).toHaveClass('hover:bg-bg-ui-hover', 'hover:text-text-primary');
    expect(quiet).toHaveStyle({ paddingLeft: '32px' });
    expect(tree).toHaveClass(
      'before:left-[9px]',
      'before:opacity-60',
      'group-hover/tree:before:opacity-100',
    );
  });

  it('lights the shared spine for a nested row without drawing a parallel guide', () => {
    render(
      <NoteOutline
        entries={ENTRIES}
        current="detail"
        onOpen={() => undefined}
        variant="rail"
      />,
    );

    const active = screen.getByRole('button', { name: 'Detail' });
    const activeNode = active.querySelector('[data-outline-current-node]');
    expect(activeNode).toHaveStyle({ left: '9.5px' });
    expect(active).toHaveStyle({ paddingLeft: '36px' });
    expect(active.closest('ol')?.className).not.toContain('before:');
  });

  it('keeps every row interaction shape on the same edges at every depth', () => {
    render(
      <NoteOutline
        entries={ENTRIES}
        current="deeper"
        onOpen={() => undefined}
        variant="rail"
      />,
    );

    const active = screen.getByRole('button', { name: 'Deeper' });
    const nestedList = active.closest('ol');
    expect(active.querySelector('[data-outline-current-node]')).toHaveStyle({ left: '9.5px' });
    expect(active).toHaveStyle({ paddingLeft: '40px' });
    expect(active).toHaveClass('w-full', 'rounded-control');
    expect(nestedList).not.toHaveClass('ml-[3px]', 'pl-px');
  });

  it('says nothing about where the reader is when the caret is above the first heading', () => {
    renderOutline(null);

    expect(screen.queryByRole('button', { current: 'location' })).not.toBeInTheDocument();
  });

  it('keeps the whole heading within reach of a truncated row', () => {
    renderOutline();

    // The pane is 208px wide, so a long heading is drawn with an ellipsis and
    // the row still answers what it says.
    expect(screen.getByRole('button', { name: 'Summary' })).toHaveAttribute('title', 'Summary');
  });

  it('follows a section when its row is pressed', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderOutline();

    await user.click(screen.getByRole('button', { name: 'Deeper' }));

    expect(onOpen).toHaveBeenCalledWith('deeper');
  });

  it('has a name a screen reader can find the tree by', () => {
    renderOutline();

    expect(within(screen.getByRole('navigation', { name: '目录' })).getAllByRole('button')).toHaveLength(
      4,
    );
  });

  it('brings the active rail entry into the sidebar scrollport', async () => {
    const outline = (current: string | null) => (
      <div data-sidebar-body>
        <NoteOutline entries={ENTRIES} current={current} onOpen={() => undefined} variant="rail" />
      </div>
    );
    const view = render(outline(null));
    const scroller = view.container.querySelector<HTMLElement>('[data-sidebar-body]');
    const detail = screen.getByRole('button', { name: 'Detail' });
    if (scroller === null) {
      throw new Error('Expected a sidebar scrollport.');
    }

    scroller.scrollTop = 120;
    scroller.getBoundingClientRect = () =>
      ({ top: 100, bottom: 300, height: 200, left: 0, right: 160, width: 160, x: 0, y: 100 }) as DOMRect;
    detail.getBoundingClientRect = () =>
      ({ top: 280, bottom: 300, height: 20, left: 0, right: 160, width: 160, x: 0, y: 280 }) as DOMRect;

    view.rerender(outline('detail'));

    await waitFor(() => expect(scroller.scrollTop).toBe(132));
  });
});
