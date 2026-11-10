import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PageActionButton from './PageActionButton';

describe('PageActionButton', () => {
  it('keeps button state in the shared page-action recipe', () => {
    const { rerender } = render(<PageActionButton>选择</PageActionButton>);
    const button = screen.getByRole('button', { name: '选择' });
    expect(button).toHaveClass('text-text-secondary');
    expect(button).not.toHaveAttribute('aria-pressed');

    rerender(<PageActionButton selected>选择</PageActionButton>);
    expect(button).toHaveClass('bg-bg-active-pill', 'shadow-selected');
    expect(button).not.toHaveClass('ring-1');
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('has a square icon shape for toolbar-only actions', () => {
    render(
      <PageActionButton shape="icon" aria-label="关闭搜索">
        ×
      </PageActionButton>,
    );

    expect(screen.getByRole('button', { name: '关闭搜索' })).toHaveClass(
      'size-7',
      'place-items-center',
    );
  });
});
