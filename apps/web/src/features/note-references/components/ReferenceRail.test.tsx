import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import ReferenceRail from './ReferenceRail';
import type { NoteMaterial } from '../model/note-material';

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
  readonly text?: string;
  readonly lineCount?: number;
  readonly lineScreenTop?: (line: number) => number | null;
  readonly referenceAnchorPoint?: (
    reference: NoteMaterial,
    occurrence: number,
  ) => { readonly x: number; readonly y: number } | null;
  readonly stale?: boolean;
  readonly activeLine?: number;
}

/** Forty lines with a paragraph on every even line. */
const DEFAULT_TEXT = Array.from(
  { length: 40 },
  (_, index) => (index % 2 === 0 ? `line ${String(index)}` : ''),
).join('\n');

/**
 * Draws the rail in a window of 400px.
 *
 * jsdom lays nothing out, so the window's own box is answered here: without a
 * height the rail correctly refuses to place cards it cannot see.
 */
const renderRail = ({
  references = [reference({ id: 'a', label: 'A note', line: 2 })],
  text = DEFAULT_TEXT,
  lineCount = 40,
  lineScreenTop = (line) => 10 + line * 40,
  referenceAnchorPoint,
  stale = false,
  activeLine = 2,
}: RenderOptions = {}) => {
  const onReveal = vi.fn();
  const view = render(
    <MemoryRouter>
      <ReferenceRail
        references={references}
        text={text}
        lineCount={lineCount}
        lineScreenTop={lineScreenTop}
        contentRef={createRef<HTMLElement>()}
        revision="1"
        activeLine={activeLine}
        onReveal={onReveal}
        stale={stale}
        referenceAnchorPoint={referenceAnchorPoint}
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
    expect(screen.getByRole('complementary', { name: '段落旁' })).toBeInTheDocument();
    expect(screen.queryByText('2 份已锚定')).not.toBeInTheDocument();
  });

  it('does not repeat the paragraph label the connector already establishes', () => {
    renderRail();

    expect(screen.queryByRole('heading', { name: '第 1 段' })).not.toBeInTheDocument();
    expect(screen.queryByText('1 份材料')).not.toBeInTheDocument();
  });

  it('reveals the line a card names', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderRail();

    await user.click(screen.getByRole('button', { name: /A note/ }));

    expect(onReveal).toHaveBeenCalledWith(2);
  });

  it('marks the material group that belongs to the caret paragraph', () => {
    renderRail({
      references: [
        reference({ id: 'a', label: 'A note', line: 2 }),
        reference({ id: 'b', label: 'B note', line: 6 }),
      ],
      activeLine: 2,
    });

    expect(document.querySelector('[data-reference-line="2"]')).toHaveAttribute(
      'data-active',
      'true',
    );
    expect(document.querySelector('[data-reference-line="6"]')).not.toHaveAttribute(
      'data-active',
    );
    expect(document.querySelectorAll('svg[data-material-connector]')).toHaveLength(0);
    expect(document.querySelectorAll('[data-material-anchor]')).toHaveLength(0);
  });

  it('gives every card a stable evidence key without drawing a connector', () => {
    renderRail({
      references: [
        reference({ id: 'a', label: 'A note', line: 2 }),
        reference({ id: 'b', label: 'B note', line: 3 }),
      ],
      text: ['line 0', '', 'first citation', 'second citation'].join('\n'),
      lineCount: 4,
      referenceAnchorPoint: (item) => ({
        x: item.id === 'a' ? 120 : 210,
        y: item.id === 'a' ? 110 : 150,
      }),
    });

    const cards = document.querySelectorAll<HTMLElement>('[data-material-card]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.dataset.evidenceKey).not.toBe(cards[1]?.dataset.evidenceKey);
    expect(document.querySelectorAll('svg[data-material-connector]')).toHaveLength(0);
  });

  it('lights both halves of an evidence pair when either is hovered', async () => {
    const user = userEvent.setup();
    renderRail();

    const card = document.querySelector<HTMLElement>('[data-material-card]');
    const key = card?.dataset.evidenceKey;
    expect(key).toBeDefined();

    const source = document.createElement('span');
    source.setAttribute('data-evidence-key', key ?? '');
    document.body.append(source);

    await user.hover(card as HTMLElement);
    expect(card).toHaveAttribute('data-evidence-hovered', 'true');
    expect(source).toHaveAttribute('data-evidence-hovered', 'true');

    await user.unhover(card as HTMLElement);
    expect(card).not.toHaveAttribute('data-evidence-hovered');
    expect(source).not.toHaveAttribute('data-evidence-hovered');
    source.remove();
  });

  it('numbers repeated links to one target independently of other links', () => {
    renderRail({
      references: [
        reference({ id: 'target', label: 'First target', line: 2 }),
        reference({ id: 'other', label: 'Other', line: 2 }),
        reference({ id: 'target', label: 'Second target', line: 2 }),
      ],
    });

    expect(
      [...document.querySelectorAll<HTMLElement>('[data-material-card]')].map(
        (card) => card.dataset.evidenceKey,
      ),
    ).toEqual([
      'evidence:link:2:orgdown://journal/target:0',
      'evidence:link:2:orgdown://journal/other:0',
      'evidence:link:2:orgdown://journal/target:1',
    ]);
  });

  it('marks nothing when the caret is outside a paragraph with material', () => {
    renderRail({
      references: [reference({ id: 'a', label: 'A note', line: 2 })],
      activeLine: 1,
    });

    expect(document.querySelector('[data-reference-line="2"]')).not.toHaveAttribute(
      'data-active',
    );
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
    expect(card.closest('[data-material-card]')).toHaveTextContent('按上次保存');

    await user.click(card);

    expect(onReveal).not.toHaveBeenCalled();
  });

  it('counts the references outside the window and offers the nearest one', async () => {
    const user = userEvent.setup();
    const { onReveal } = renderRail({
      references: [
        reference({ id: 'above', label: 'Above', line: 0 }),
        reference({ id: 'here', label: 'Here', line: 4 }),
      ],
      lineScreenTop: (line) => (line === 0 ? -1000 : 130),
    });

    const rail = screen.getByRole('complementary', { name: '段落旁' });
    await user.click(within(rail).getByRole('button', { name: '上方 1 段' }));

    expect(onReveal).toHaveBeenCalledWith(0);
    expect(document.querySelector('[data-reference-line="4"]')).not.toBeNull();
  });

  it('names the references whose line is gone', async () => {
    const user = userEvent.setup();
    renderRail({
      references: [
        reference({ id: 'here', label: 'Here', line: 2 }),
        reference({ id: 'gone', label: 'Gone', line: null }),
        reference({ id: 'past', label: 'Past', line: 99 }),
      ],
      lineCount: 10,
    });

    const rail = screen.getByRole('complementary', { name: '段落旁' });
    const group = within(rail).getByRole('button', { name: '位置未知 2 条' });

    await user.click(group);

    expect(within(rail).getByRole('link', { name: 'Gone' })).toBeInTheDocument();
    expect(within(rail).getByRole('link', { name: 'Past' })).toBeInTheDocument();
  });

  it('says nothing when the note points at nothing', () => {
    renderRail({ references: [] });

    expect(screen.queryByRole('complementary', { name: '段落旁' })).not.toBeInTheDocument();
  });

});
