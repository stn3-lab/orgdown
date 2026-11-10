import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PageField from './PageField';

describe('PageField', () => {
  it('owns the quiet input surface and its adornments', () => {
    render(
      <PageField leading={<span>+</span>} trailing={<kbd>Enter</kbd>}>
        <input aria-label="新文稿标题" />
      </PageField>,
    );

    const field = screen.getByLabelText('新文稿标题').closest('[data-field]');
    expect(field).toHaveAttribute('data-page-field', 'input');
    expect(field).toHaveClass('border-border-subtle', 'bg-bg-content/60');
    expect(field).not.toHaveClass('ring-1');
    expect(screen.getByText('+')).toBeInTheDocument();
    expect(screen.getByText('Enter')).toBeInTheDocument();
  });

  it('can be a borderless toolbar field', () => {
    render(
      <PageField variant="inline">
        <input aria-label="搜索工作区" />
      </PageField>,
    );

    const field = screen.getByLabelText('搜索工作区').closest('[data-field]');
    expect(field).toHaveAttribute('data-page-field', 'inline');
    expect(field).toHaveClass('relative', 'flex-1');
    expect(field).not.toHaveClass('border');
  });
});
