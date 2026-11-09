import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DocumentSurface from './DocumentSurface';

const widthOf = (width: number) => (): DOMRect =>
  ({
    width,
    height: 800,
    top: 0,
    right: width,
    bottom: 800,
    left: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  }) as DOMRect;

const renderSurface = (
  availableWidth: number,
  onMarginVisibilityChange?: (visible: boolean) => void,
) => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(widthOf(availableWidth));
  return (
  render(
    <div data-main-scroll>
      <DocumentSurface
        title="Reading notes"
        margin={<aside aria-label="文稿侧栏">Evidence</aside>}
        onMarginVisibilityChange={onMarginVisibilityChange}
      >
        <p>Body</p>
      </DocumentSurface>
    </div>,
  )
  );
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DocumentSurface evidence margin', () => {
  it('shows the margin when the writing column has room for it', async () => {
    renderSurface(1320);

    expect(await screen.findByRole('complementary', { name: '文稿侧栏' })).toBeInTheDocument();
  });

  it('hides the margin when the rail and chat squeeze the writing column', async () => {
    const visibility = vi.fn();
    renderSurface(1040, visibility);

    await waitFor(() => {
      expect(
        screen.queryByRole('complementary', { name: '文稿侧栏' }),
      ).not.toBeInTheDocument();
    });
    expect(visibility).toHaveBeenLastCalledWith(false);
  });
});
