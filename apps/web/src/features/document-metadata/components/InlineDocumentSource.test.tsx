import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import InlineDocumentSource from './InlineDocumentSource';

describe('InlineDocumentSource', () => {
  it('draws a single-line keyword as native source rather than a nested input', () => {
    render(
      <InlineDocumentSource
        label="信息 · DOWNLOAD"
        source="#+DOWNLOAD: screenshot.png"
        shape="keyword"
      />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('#+DOWNLOAD: screenshot.png')).toHaveAttribute(
      'data-inline-document-source',
      'keyword',
    );
  });

  it('shows the document source when a keyword changes', () => {
    const { rerender } = render(
      <InlineDocumentSource
        label="信息 · TITLE"
        source="#+TITLE: First"
        shape="keyword"
      />,
    );

    rerender(
      <InlineDocumentSource
        label="信息 · TITLE"
        source="#+TITLE: Second"
        shape="keyword"
      />,
    );

    expect(screen.getByText('#+TITLE: Second')).toHaveAttribute(
      'data-inline-document-source',
      'keyword',
    );
  });

  it('draws a drawer through the native disclosure header', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const source = [':PROPERTIES:', ':ID: one', ':END:'].join('\n');

    render(
      <InlineDocumentSource
        label="属性 · 1"
        source={source}
        shape="drawer"
        onToggle={onToggle}
      />,
    );

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    const disclosure = screen.getByRole('button', { name: '展开 :PROPERTIES:' });
    expect(disclosure).toHaveClass('inline-flex');
    expect(disclosure).toHaveClass('group');
    expect(disclosure).not.toHaveClass('w-full');
    await user.click(disclosure);

    expect(onToggle).toHaveBeenCalledWith(true);
    expect(screen.getByRole('button', { name: '展开 :PROPERTIES:' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText(':PROPERTIES:')).toBeInTheDocument();
    const glyph = disclosure.querySelector('[data-source-range-disclosure]');
    expect(glyph).toHaveAttribute('data-source-range-disclosure', 'collapsed');
    expect(glyph).toHaveClass(
      'text-text-disabled',
      'transition-[color,background-color]',
      'group-hover:bg-panel-surface',
      'group-hover:text-text-secondary',
    );
  });

  it('shows a delimited block as source and attaches its toggle to the opener', async () => {
    const user = userEvent.setup();
    const source = ['#+BEGIN_SRC python', 'print(1)', '#+END_SRC'].join('\n');
    const onToggle = vi.fn();

    render(
      <InlineDocumentSource
        label="块 · SRC · python"
        source={source}
        shape="block"
        expanded
        onToggle={onToggle}
      />,
    );

    const toggle = screen.getByRole('button', { name: '收起 #+BEGIN_SRC python' });
    expect(toggle).toHaveAttribute('data-source-range-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      toggle.querySelector('[data-source-range-disclosure]'),
    ).toHaveAttribute('data-source-range-disclosure', 'expanded');
    expect(toggle.closest('[data-inline-document-source="block"]')).toHaveAttribute(
      'data-inline-document-expanded',
      'true',
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await user.click(toggle);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it('keeps authored indentation in the folded opener', () => {
    render(
      <InlineDocumentSource
        label="属性 · 1"
        source={['  :PROPERTIES:', '  :ID: one', '  :END:'].join('\n')}
        shape="drawer"
      />,
    );

    const label = screen
      .getByRole('button', { name: '展开 :PROPERTIES:' })
      .querySelector('.cm-org-source-chip > span');
    expect(label?.textContent).toBe('  :PROPERTIES:');
    expect(label).toHaveClass('whitespace-pre');
  });

  it('lets the folded header pass vertical key navigation back to the editor', async () => {
    const user = userEvent.setup();
    const onNavigateOut = vi.fn();

    render(
      <InlineDocumentSource
        label="属性 · 1"
        source={':PROPERTIES:\n:END:'}
        shape="drawer"
        onNavigateOut={onNavigateOut}
      />,
    );

    const header = screen.getByRole('button', { name: '展开 :PROPERTIES:' });
    header.focus();
    await user.keyboard('{ArrowDown}');

    expect(onNavigateOut).toHaveBeenCalledWith(1);
  });
});
