import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MarginAnnotationCard from './MarginAnnotationCard';

describe('MarginAnnotationCard', () => {
  it('renders one compact summary and opens its detail', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(
      <MarginAnnotationCard
        kind="reference"
        title="A note"
        summary="A sentence around the link."
        meta="引用 · L12"
        onToggle={onToggle}
      >
        <p>Reference detail</p>
      </MarginAnnotationCard>,
    );

    expect(screen.queryByText('Reference detail')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '展开：A note' }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('draws the detail inside an expanded card', () => {
    render(
      <MarginAnnotationCard
        kind="information"
        title="Document information"
        expanded
        onToggle={vi.fn()}
      >
        <p>#+AUTHOR: San</p>
      </MarginAnnotationCard>,
    );

    expect(screen.getByText('#+AUTHOR: San')).toBeInTheDocument();
    expect(document.querySelector('[data-margin-kind="information"]')).toHaveAttribute(
      'data-expanded',
      'true',
    );
  });

  it('keeps the primary action quiet when its source is stale', async () => {
    const user = userEvent.setup();
    const onActivate = vi.fn();

    render(
      <MarginAnnotationCard
        kind="comment"
        title="An unanchored comment"
        disabled
        onActivate={onActivate}
      />,
    );

    await user.click(screen.getByRole('button', { name: '评论：An unanchored comment' }));

    expect(onActivate).not.toHaveBeenCalled();
  });
});
