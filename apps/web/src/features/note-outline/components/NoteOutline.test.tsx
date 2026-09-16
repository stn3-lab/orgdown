import { render, screen, within } from '@testing-library/react';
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
});
