import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExportMenu from './ExportMenu';

/** Renders the menu with spies on every format. */
const renderMenu = () => {
  const handlers = { onMarkdown: vi.fn(), onHtml: vi.fn(), onBook: vi.fn(), onPdf: vi.fn() };
  render(<ExportMenu {...handlers} />);
  return handlers;
};

describe('ExportMenu', () => {
  it('keeps the formats out of the header until they are asked for', async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole('button', { name: '导出' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Markdown（.md）',
      'HTML（.html）',
      '日记（一本 EPUB）',
      'PDF（打印 / 另存为）',
    ]);
  });

  it('offers the journal as a book, not only as a document', async () => {
    /*
     * `F-OI-001` US-OI-001.2 (`ADR-0154`): what a person keeps a journal for is
     * reading it back, and that is a book rather than a folder of files.
     */
    const user = userEvent.setup();
    const handlers = renderMenu();

    await user.click(screen.getByRole('button', { name: '导出' }));
    await user.click(screen.getByRole('menuitem', { name: '日记（一本 EPUB）' }));

    expect(handlers.onBook).toHaveBeenCalledTimes(1);
    expect(handlers.onPdf).not.toHaveBeenCalled();
  });

  it('runs the chosen format and closes', async () => {
    const user = userEvent.setup();
    const handlers = renderMenu();

    await user.click(screen.getByRole('button', { name: '导出' }));
    await user.click(screen.getByRole('menuitem', { name: 'HTML（.html）' }));

    expect(handlers.onHtml).toHaveBeenCalledTimes(1);
    expect(handlers.onPdf).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes on Escape and hands focus back to the trigger', async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole('button', { name: '导出' });
    await user.click(trigger);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes when the pointer goes somewhere else on the page', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: '导出' }));
    await user.click(document.body);

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('walks the formats with the arrow keys', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: '导出' }));
    // Focus is still on the trigger after the click, so the first press has to
    // cross into the menu.
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Markdown（.md）' })).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'HTML（.html）' })).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Markdown（.md）' })).toHaveFocus();
  });
});
