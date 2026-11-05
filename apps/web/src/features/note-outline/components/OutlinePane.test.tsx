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

/** The scrollport around the expanded tree. */
const scrollport = (): HTMLElement =>
  screen.getByRole('navigation', { name: '目录' }).parentElement as HTMLElement;

/** The lane a mark is drawn in, which is where the rail puts it. */
const laneOf = (name: RegExp): HTMLElement =>
  screen.getByRole('button', { name }).closest('li') as HTMLElement;

/** The map's own layer: the blocks of writing, which are decoration. */
const mapLayer = (): HTMLElement =>
  screen.getByRole('navigation', { name: '目录' }).querySelector('[data-rail-map]') as HTMLElement;

describe('the outline pane', () => {
  it('rests as a map with no pane title, count or card header', () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);

    expect(screen.getByRole('navigation', { name: '目录' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /One|Two|Three|Four/ })).toHaveLength(4);
    expect(screen.queryByText('大纲')).not.toBeInTheDocument();
    expect(screen.queryByText('4')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '展开大纲' })).toBeInTheDocument();
  });

  it('opens the tree in place and gives it one way back', async () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    expect(screen.getByRole('button', { name: 'One' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Four' })).toBeInTheDocument();
    expect(screen.queryByText('大纲')).not.toBeInTheDocument();
    expect(screen.queryByText('4')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '收起大纲' }));
    expect(screen.getByRole('button', { name: '展开大纲' })).toBeInTheDocument();
  });

  it('brings the section the caret is in into sight', async () => {
    const onOpen = vi.fn();
    const { rerender } = render(
      <OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={onOpen} />,
    );
    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    const list = scrollport();
    Object.defineProperty(list, 'clientHeight', { value: 100, configurable: true });
    list.scrollTop = 0;
    stubBox(list, 0, 100);
    stubBox(screen.getByRole('button', { name: 'One' }), 0, 30);
    stubBox(screen.getByRole('button', { name: 'Two' }), 30, 30);
    stubBox(screen.getByRole('button', { name: 'Three' }), 60, 30);
    stubBox(screen.getByRole('button', { name: 'Four' }), 90, 30);

    rerender(<OutlinePane entries={ENTRIES} current="four" text={NOTE} onOpen={onOpen} />);

    expect(list.scrollTop).toBe(32);
  });

  it('leaves the tree alone when the current row is already on screen', async () => {
    const { rerender } = render(
      <OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />,
    );
    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    const list = scrollport();
    Object.defineProperty(list, 'clientHeight', { value: 100, configurable: true });
    list.scrollTop = 40;
    stubBox(list, 0, 100);
    stubBox(screen.getByRole('button', { name: 'Two' }), 30, 30);

    rerender(<OutlinePane entries={ENTRIES} current="two" text={NOTE} onOpen={vi.fn()} />);

    expect(list.scrollTop).toBe(40);
  });

  it('closes on Escape so navigation never becomes a place to get stuck', async () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    await userEvent.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: '展开大纲' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'One' })).not.toBeInTheDocument();
  });

  it('closes when the pointer returns to the page', async () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    await userEvent.click(document.body);

    expect(screen.getByRole('button', { name: '展开大纲' })).toBeInTheDocument();
  });

  it('follows a section and closes after the jump', async () => {
    const onOpen = vi.fn();
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));

    await userEvent.click(screen.getByRole('button', { name: 'Two' }));

    expect(onOpen).toHaveBeenCalledWith('two');
    expect(screen.getByRole('button', { name: '展开大纲' })).toBeInTheDocument();
  });

  it('puts a mark where the note writes its section', () => {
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
      />,
    );

    expect(laneOf(/^Top/)).toHaveStyle({ top: '0px' });
    expect(laneOf(/^Middle/)).toHaveStyle({ top: '153px' });
    expect(laneOf(/^Foot/)).toHaveStyle({ top: '306px' });
  });

  it('says what a mark cannot when the pointer is on it', async () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await userEvent.hover(screen.getByRole('button', { name: /^Two/ }));

    const card = screen.getByRole('tooltip');
    expect(card).toHaveTextContent('Two');
    expect(card).toHaveTextContent('2 行');
  });

  it('draws the writing between the sections, stepped in by how deep it is', () => {
    render(<OutlinePane entries={ENTRIES} current={null} text={NOTE} onOpen={vi.fn()} />);

    const blocks = mapLayer().querySelectorAll('span');
    expect(blocks).toHaveLength(4);
    expect([...blocks].map((block) => (block as HTMLElement).style.left)).toEqual([
      '7px',
      '10px',
      '13px',
      '16px',
    ]);
    expect(mapLayer()).toHaveAttribute('aria-hidden', 'true');
  });

  it('marks the current section once, on the rail and in the tree', async () => {
    render(<OutlinePane entries={ENTRIES} current="three" text={NOTE} onOpen={vi.fn()} />);

    const currentMark = screen.getByRole('button', { name: /^Three/ });
    expect(currentMark).toHaveAttribute('aria-current', 'location');

    await userEvent.click(screen.getByRole('button', { name: '展开大纲' }));
    const currentRow = screen.getByRole('button', { name: 'Three' });
    expect(currentRow).toHaveAttribute('aria-current', 'location');
    expect(document.querySelectorAll('[aria-current="location"]')).toHaveLength(1);
  });
});
