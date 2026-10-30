import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import ReferenceRail from './ReferenceRail';

/** One reference the rail can draw, with the fields the test cares about. */
const reference = (
  overrides: Partial<BacklinkSource> & Pick<BacklinkSource, 'id'>,
): BacklinkSource => ({
  kind: 'journal',
  label: `entry ${overrides.id}`,
  day: '2026-10-01',
  line: 0,
  context: '',
  ...overrides,
});

interface RenderOptions {
  readonly references?: readonly BacklinkSource[];
  readonly lineCount?: number;
  readonly lineScreenTop?: (line: number) => number | null;
  readonly stale?: boolean;
}

/**
 * Draws the rail in a window of 400px.
 *
 * jsdom lays nothing out, so the window's own box is answered here: without a
 * height the rail correctly refuses to place cards it cannot see.
 */
const renderRail = ({
  references = [reference({ id: 'a', label: 'A note', line: 2 })],
  lineCount = 20,
  lineScreenTop = (line) => 10 + line * 40,
  stale = false,
}: RenderOptions = {}) => {
  const onReveal = vi.fn();
  const view = render(
    <MemoryRouter>
      <ReferenceRail
        references={references}
        lineCount={lineCount}
        lineScreenTop={lineScreenTop}
        contentRef={createRef<HTMLElement>()}
        revision="1"
        onReveal={onReveal}
        stale={stale}
      />
    </MemoryRouter>,
  );
  return { ...view, onReveal };
};

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 288,
    bottom: 400,
    width: 288,
    height: 400,
    toJSON: () => ({}),
  } as DOMRect);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ReferenceRail', () => {
  it('stands each card on the line that quotes it', () => {
    renderRail({
      references: [
        reference({ id: 'a', label: 'A note', line: 2 }),
        reference({ id: 'b', label: 'B entry', line: 6 }),
      ],
    });

    const first = document.querySelector<HTMLElement>('[data-reference-line="2"]');
    const second = document.querySelector<HTMLElement>('[data-reference-line="6"]');

    // `lineScreenTop` is 10 + line × 40, in a window whose top is 0.
    expect(first?.style.top).toBe('90px');
    expect(second?.style.top).toBe('250px');
    expect(screen.getByRole('complementary', { name: '引用' })).toHaveTextContent('2');
  });

  it('reveals the line a card names', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderRail();

    await user.click(screen.getByRole('button', { name: /A note/ }));

    expect(onReveal).toHaveBeenCalledWith(2);
  });

  /*
   * While the text on screen is ahead of the saved file, the index's line
   * numbers describe a different document. The card says which version it
   * knows and does not pretend to lead to a line (`ADR-0290`).
   */
  it('does not lead anywhere while the document has unsaved text', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderRail({ stale: true });

    const card = screen.getByRole('button', { name: /A note/ });
    expect(card).toHaveAttribute('aria-disabled', 'true');
    expect(card).toHaveTextContent('按上次保存');

    await user.click(card);

    expect(onReveal).not.toHaveBeenCalled();
  });

  it('counts the references outside the window and offers the nearest one', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderRail({
      references: [
        reference({ id: 'above', label: 'Above', line: 0 }),
        reference({ id: 'here', label: 'Here', line: 3 }),
      ],
      lineScreenTop: (line) => (line === 0 ? -1000 : 130),
    });

    const rail = screen.getByRole('complementary', { name: '引用' });
    await user.click(within(rail).getByRole('button', { name: '上方 1 条' }));

    expect(onReveal).toHaveBeenCalledWith(0);
    expect(document.querySelector('[data-reference-line="3"]')).not.toBeNull();
  });

  it('names the references whose line is gone', async () => {
    const user = userEvent.setup();
    renderRail({
      references: [
        reference({ id: 'here', label: 'Here', line: 1 }),
        reference({ id: 'gone', label: 'Gone', line: null }),
        reference({ id: 'past', label: 'Past', line: 99 }),
      ],
      lineCount: 10,
    });

    const rail = screen.getByRole('complementary', { name: '引用' });
    const group = within(rail).getByRole('button', { name: '位置未知 2 条' });

    await user.click(group);

    expect(within(rail).getByRole('link', { name: 'Gone' })).toBeInTheDocument();
    expect(within(rail).getByRole('link', { name: 'Past' })).toBeInTheDocument();
  });

  it('says nothing when the note points at nothing', () => {
    renderRail({ references: [] });

    expect(screen.queryByRole('complementary', { name: '引用' })).not.toBeInTheDocument();
  });
});
