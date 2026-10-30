import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OutlineEntry } from '../model/outline';
import OutlinePane from './OutlinePane';

/** Four sections, each one written under the last. */
const ENTRIES: readonly OutlineEntry[] = [
  { anchor: 'one', title: 'One', level: 1, line: 0 },
  { anchor: 'two', title: 'Two', level: 2, line: 2 },
  { anchor: 'three', title: 'Three', level: 3, line: 4 },
  { anchor: 'four', title: 'Four', level: 4, line: 6 },
];

/**
 * The note those four sections are written in: a heading, then a line of what it
 * says. Eight lines, with the headings on the lines the entries name.
 */
const NOTE = ['* One', 'first', '* Two', 'second', '* Three', 'third', '* Four', 'fourth'].join(
  '\n',
);

/** jsdom has no layout, so the pane's boxes are stated rather than measured. */
const stubBox = (element: HTMLElement, top: number, height: number): void => {
  element.getBoundingClientRect = () =>
    ({
      top,
      bottom: top + height,
      height,
      left: 0,
      right: 0,
      width: 0,
      x: 0,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
};

/** The scrollport `OutlinePane` puts around the tree. */
const scrollport = (): HTMLElement =>
  screen.getByRole('navigation', { name: '目录' }).parentElement as HTMLElement;

/** The lane a mark is drawn in, which is where the rail puts it. */
const laneOf = (name: RegExp): HTMLElement =>
  screen.getByRole('button', { name }).closest('li') as HTMLElement;

/** The map's own layer: the blocks of writing, which are decoration. */
const mapLayer = (): HTMLElement =>
  screen.getByRole('navigation', { name: '目录' }).querySelector('[data-rail-map]') as HTMLElement;

describe('the outline pane', () => {
  it('says what it is', () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded={false}
        onFold={vi.fn()}
      />,
    );

    // A pane has to answer for itself: the reading surface's copy of the same
    // tree has no title, because there the document around it is the answer.
    expect(screen.getByText('大纲')).toBeInTheDocument();
    /* How much outline there is: the one number that says what folding costs. */
    expect(screen.getByText('4')).toBeInTheDocument();
  });

  it('brings the section the caret is in into sight', () => {
    const onOpen = vi.fn();
    const { rerender } = render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={onOpen}
        folded={false}
        onFold={vi.fn()}
      />,
    );

    const list = scrollport();
    Object.defineProperty(list, 'clientHeight', { value: 100, configurable: true });
    list.scrollTop = 0;
    stubBox(list, 0, 100);
    /* Rows are 30px tall, so the fourth begins 90px down the pane's content. */
    stubBox(screen.getByRole('button', { name: 'One' }), 0, 30);
    stubBox(screen.getByRole('button', { name: 'Two' }), 30, 30);
    stubBox(screen.getByRole('button', { name: 'Three' }), 60, 30);
    stubBox(screen.getByRole('button', { name: 'Four' }), 90, 30);

    rerender(
      <OutlinePane
        entries={ENTRIES}
        current="four"
        text={NOTE}
        onOpen={onOpen}
        folded={false}
        onFold={vi.fn()}
      />,
    );

    /*
     * The row's bottom lands 12px above the pane's, and the page itself is not
     * asked to scroll: `revealOffset` is arithmetic, not `scrollIntoView`.
     */
    expect(list.scrollTop).toBe(32);
  });

  it('leaves the pane alone when the current row is already on screen', () => {
    const onFold = vi.fn();
    const { rerender } = render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded={false}
        onFold={onFold}
      />,
    );

    const list = scrollport();
    Object.defineProperty(list, 'clientHeight', { value: 100, configurable: true });
    list.scrollTop = 40;
    stubBox(list, 0, 100);
    /* 30px into the window, against a pane scrolled 40px: well inside it. */
    stubBox(screen.getByRole('button', { name: 'Two' }), 30, 30);

    rerender(
      <OutlinePane
        entries={ENTRIES}
        current="two"
        text={NOTE}
        onOpen={vi.fn()}
        folded={false}
        onFold={onFold}
      />,
    );

    expect(list.scrollTop).toBe(40);
  });

  it('asks for the rail when its control is pressed', async () => {
    const onFold = vi.fn();
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded={false}
        onFold={onFold}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: '折叠大纲' }));

    expect(onFold).toHaveBeenCalledWith(true);
  });

  it('draws the rail instead of the tree, and every section on it, when folded', () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current="three"
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    // The pane is gone: a folded outline is not a hidden pane with a scrollbar.
    expect(screen.queryByRole('button', { name: '折叠大纲' })).not.toBeInTheDocument();
    expect(screen.queryByText('One')).not.toBeInTheDocument();
    /*
     * The landmark is the same in both states, so folding the pane does not move
     * a screen reader to a different place.
     */
    expect(screen.getByRole('navigation', { name: '目录' })).toBeInTheDocument();
    /* One mark per section, in document order, each one naming its section. */
    expect(screen.getAllByRole('button', { name: /One|Two|Three|Four/ })).toHaveLength(4);
    /* The mark for the section being written is the one that says where we are. */
    expect(screen.getByRole('button', { name: /^Three/ })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  it('puts a mark where the note writes its section', () => {
    /*
     * The rail is a ruler of the document (`ADR-0092`), so the marks sit by
     * line, not by turn: a section on the note's last line is drawn at the foot
     * of the rail. jsdom reports no height, so the rail draws its assumed band
     * of 320px less the half-lane at each end — 306px for a hundred-line note.
     */
    const hundredLines = Array.from({ length: 101 }, () => 'line').join('\n');
    render(
      <OutlinePane
        entries={[
          { anchor: 'top', title: 'Top', level: 1, line: 0 },
          { anchor: 'middle', title: 'Middle', level: 1, line: 50 },
          { anchor: 'foot', title: 'Foot', level: 1, line: 100 },
        ]}
        current={null}
        text={hundredLines}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    expect(laneOf(/^Top/)).toHaveStyle({ top: '0px' });
    expect(laneOf(/^Middle/)).toHaveStyle({ top: '153px' });
    expect(laneOf(/^Foot/)).toHaveStyle({ top: '306px' });
  });

  it('says what a mark cannot when the pointer is on it', async () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    // Nothing is said until it is asked for: a rail is a place to click, and the
    // cards beside it are previews rather than a second list drawn sideways.
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await userEvent.hover(screen.getByRole('button', { name: /^Two/ }));

    const card = screen.getByRole('tooltip');
    expect(card).toHaveTextContent('Two');
    /* The half a rail cannot draw: whether the section is a page or a line. */
    expect(card).toHaveTextContent('2 行');
  });

  it('draws the writing between the sections, stepped in by how deep it is', () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    /*
     * The marks say where the sections are; the map says where the *writing* is
     * (`ADR-0108`). Four lines are written under four headings, so four blocks,
     * each one a step further from the rail's spine than the last — which is the
     * shape a minimap has (R63).
     */
    const blocks = mapLayer().querySelectorAll('span');
    expect(blocks).toHaveLength(4);
    expect([...blocks].map((block) => (block as HTMLElement).style.left)).toEqual([
      '9px',
      '12px',
      '15px',
      '18px',
    ]);
    /* Decoration, and it says so: the sections are what a reader is told about. */
    expect(mapLayer()).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws the current section the way the pane draws its current row', () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current="three"
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    /*
     * M3's navigation rail marks the active destination with a pill *behind* the
     * item rather than by colouring the item alone (R67), and the pane's current
     * row is the same pill. Colouring the mark and nothing else is what made the
     * folded rail read as a scrollbar.
     */
    const current = screen.getByRole('button', { name: /^Three/ });
    const indicator = current.querySelector('span[aria-hidden="true"]');
    expect(indicator?.className).toContain('bg-brand-primary/15');
    expect((current.lastElementChild as HTMLElement).className).toContain('bg-brand-primary');
    /* And only one section is the one the caret is in. */
    expect(current.parentElement?.querySelectorAll('.bg-brand-primary\\/15')).toHaveLength(1);
  });

  it('keeps the card beside the rail when the mark is at its head', async () => {
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={vi.fn()}
      />,
    );

    await userEvent.hover(screen.getByRole('button', { name: /^One/ }));

    /*
     * The card is centred on its mark and slid back inside the rail: the mark at
     * the head of the document would otherwise draw half a card above the rail.
     * The pointer stays on the mark it is on, which is the point of moving the
     * card instead.
     */
    expect(screen.getByRole('tooltip').style.transform).toContain('translateY(calc(-50% + 31px))');
  });

  /*
   * Stacked above the references (`ADR-0290`), a folded outline cannot keep a
   * rail: the rail's width belongs to the column, and its height belongs to the
   * cards below. Folded, it is its header.
   */
  it('keeps only its header when a stacked pane is folded', async () => {
    const onFold = vi.fn();
    render(
      <OutlinePane
        variant="section"
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={vi.fn()}
        folded
        onFold={onFold}
      />,
    );

    expect(screen.getByText('大纲')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '目录' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '折叠大纲' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    expect(onFold).toHaveBeenCalledWith(false);
  });

  it('goes to a section from the rail, and comes back from it', async () => {
    const onOpen = vi.fn();
    const onFold = vi.fn();
    render(
      <OutlinePane
        entries={ENTRIES}
        current={null}
        text={NOTE}
        onOpen={onOpen}
        folded
        onFold={onFold}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /^Two/ }));
    expect(onOpen).toHaveBeenCalledWith('two');

    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));
    expect(onFold).toHaveBeenCalledWith(false);
  });
});
