import { describe, expect, it } from 'vitest';
import {
  lineOfCaret,
  offsetOfLine,
  OUTLINE_CHARACTER_MINIMUM,
  OUTLINE_MINIMUM,
  outlineOf,
  outlineRows,
  outlineTree,
  sectionAt,
  sectionAtViewport,
  shouldShowOutline,
  type OutlineNode,
} from './outline';

describe('outlineOf', () => {
  const NOTE = [
    '* Summary',
    'prose',
    '** Detail',
    'more',
    '* TODO Ship it :work:',
    '*  ',
    'an untitled section',
  ].join('\n');

  it('lists the sections in document order, with their depth', () => {
    expect(outlineOf(NOTE)).toEqual([
      // The line travels with the entry: an editor needs a position, and an
      // anchor is only a destination (`ADR-0060`).
      { anchor: 'summary', title: 'Summary', level: 1, line: 0 },
      { anchor: 'detail', title: 'Detail', level: 2, line: 2 },
      // The keyword and the tags are not the heading's name.
      { anchor: 'ship-it', title: 'Ship it', level: 1, line: 4 },
    ]);
  });

  it('leaves out a heading that says nothing', () => {
    // It still has an anchor — a reference has to point somewhere — but a row
    // with no words in it is not navigation.
    expect(outlineOf(NOTE).some((entry) => entry.title === '')).toBe(false);
    expect(outlineOf('*  \nprose')).toEqual([]);
  });

  it('has nothing to say about prose', () => {
    expect(outlineOf('just a thought\nand another')).toEqual([]);
  });

  it('knows when an outline is not worth showing', () => {
    const two = ['* One', '* Two'].join('\n');

    expect(outlineOf(two)).toHaveLength(OUTLINE_MINIMUM - 1);
    expect(outlineOf(NOTE).length).toBeGreaterThanOrEqual(OUTLINE_MINIMUM);
  });

  it('shows the directory for many headings or a long text', () => {
    const short = '* One\nshort';
    expect(shouldShowOutline(outlineOf(short), short)).toBe(false);

    const many = ['* One', '* Two', '* Three'].join('\n');
    expect(shouldShowOutline(outlineOf(many), many)).toBe(true);

    const long = `* One\n${'字'.repeat(OUTLINE_CHARACTER_MINIMUM)}`;
    expect(shouldShowOutline(outlineOf(long), long)).toBe(true);
  });
});

describe('placing a caret in an outline', () => {
  const NOTE = ['* One', 'prose', '** Two', 'more', '* Three'].join('\n');

  it('finds the section a line belongs to', () => {
    const entries = outlineOf(NOTE);

    expect(sectionAt(entries, 0)?.title).toBe('One');
    expect(sectionAt(entries, 1)?.title).toBe('One');
    expect(sectionAt(entries, 2)?.title).toBe('Two');
    expect(sectionAt(entries, 4)?.title).toBe('Three');
  });

  it('has no section above the first heading', () => {
    // A document's opening paragraph belongs to no section, which is what the
    // outline has to say about it.
    expect(sectionAt(outlineOf('a preamble\n* One'), 0)).toBeNull();
    expect(sectionAt([], 3)).toBeNull();
  });

  it('follows the section under the centre of the viewport', () => {
    const entries = outlineOf(['intro', '* One', 'text', '** Two', 'text', '* Three'].join('\n'));
    const tops = new Map([
      [1, 100],
      [3, 260],
      [5, 420],
    ]);

    expect(
      sectionAtViewport(entries, (line) => tops.get(line) ?? null, 0, 600)?.title,
    ).toBe('Two');
    expect(
      sectionAtViewport(entries, (line) => tops.get(line) ?? null, 0, 200),
    ).toBeNull();
  });

  it('converts a caret to a line, and a line back to a caret', () => {
    expect(lineOfCaret(NOTE, 0)).toBe(0);
    expect(lineOfCaret(NOTE, 4)).toBe(0);
    expect(lineOfCaret(NOTE, 6)).toBe(1);
    expect(offsetOfLine(NOTE, 0)).toBe(0);
    expect(offsetOfLine(NOTE, 1)).toBe(6);

    // Round trip: the offset of a line is the caret that puts you on it.
    for (const line of [0, 1, 2, 4]) {
      expect(lineOfCaret(NOTE, offsetOfLine(NOTE, line))).toBe(line);
    }
  });
});

describe('outlineTree', () => {
  /** The titles of a tree, flattened depth-first: the drawing's own order. */
  const titles = (nodes: readonly OutlineNode[]): string[] =>
    nodes.map((node) => node.entry.title);

  it('nests a section inside the one it is written under', () => {
    const tree = outlineTree(outlineOf(['* One', '** Two', '*** Three', '* Four'].join('\n')));

    expect(titles(tree)).toEqual(['One', 'Four']);
    const first = tree[0];
    expect(first?.children.map((node) => node.entry.title)).toEqual(['Two']);
    expect(first?.children[0]?.children.map((node) => node.entry.title)).toEqual(['Three']);
    expect(tree[1]?.children).toEqual([]);
  });

  it('nests by containment when levels skip', () => {
    /*
     * `*` straight to `***`: the level-3 heading *is* inside the level-1
     * section, so it is one step in rather than two. Counting stars would draw
     * a level for a section nobody wrote.
     */
    const tree = outlineTree(outlineOf(['* One', '*** Deep', '* Two'].join('\n')));

    expect(titles(tree)).toEqual(['One', 'Two']);
    expect(tree[0]?.children.map((node) => node.entry.title)).toEqual(['Deep']);
  });

  it('keeps a section with no siblings of its own level at the top', () => {
    // Two level-1 sections in a row: the second is not inside the first.
    const tree = outlineTree(outlineOf(['* One', '* Two', '* Three'].join('\n')));

    expect(tree).toHaveLength(3);
    expect(tree.every((node) => node.children.length === 0)).toBe(true);
  });

  it('carries the entries themselves, so a row still knows its line', () => {
    const entries = outlineOf(['* One', '** Two'].join('\n'));

    expect(outlineTree(entries)[0]?.children[0]?.entry).toEqual(entries[1]);
    expect(outlineTree([])).toEqual([]);
  });
});

describe('outlineRows', () => {
  it('lists every section with its depth, parents before children', () => {
    /*
     * The rail has room for a mark per section and no more, so what a row keeps
     * is how deep it is rather than how far in it is drawn.
     */
    const rows = outlineRows(outlineOf(['* One', '** Two', '*** Three', '* Four'].join('\n')));

    expect(rows.map((row) => [row.entry.title, row.depth])).toEqual([
      ['One', 0],
      ['Two', 1],
      ['Three', 2],
      ['Four', 0],
    ]);
  });

  it('spends one step of depth on a section written under a shallower one', () => {
    // `*` straight to `***`: containment is one step, not two (`ADR-0069`).
    const rows = outlineRows(outlineOf(['* One', '*** Deep'].join('\n')));

    expect(rows.map((row) => row.depth)).toEqual([0, 1]);
  });

  it('is empty for a document with no headings', () => {
    expect(outlineRows([])).toEqual([]);
  });
});
