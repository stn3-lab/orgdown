import { describe, expect, it } from 'vitest';
import type { OutlineEntry } from './outline';
import {
  BLOCK_GAP,
  BLOCK_INDENT,
  BLOCK_MAX_INDENT,
  BLOCK_MIN_HEIGHT,
  MARK_LANE,
  markLength,
  markThickness,
  previewShift,
  railBlocks,
  railLines,
  railMarks,
} from './rail';

/** An outline written on the lines given, one section each. */
const outline = (...lines: readonly number[]): readonly OutlineEntry[] =>
  lines.map((line, index) => ({
    anchor: `section-${index}`,
    title: `Section ${index}`,
    level: 1,
    line,
  }));

/** The mark positions, which is what the rail draws. */
const positions = (entries: readonly OutlineEntry[], totalLines: number, height: number): number[] =>
  railMarks(entries, totalLines, height).map((mark) => mark.at);

describe('markLength', () => {
  it('spends depth on length', () => {
    expect(markLength(0)).toBe(22);
    expect(markLength(1)).toBe(17);
    expect(markLength(2)).toBe(12);
  });

  it('keeps a deeply nested section visible rather than gone', () => {
    // `apps/web/src/test-fixtures/corpus` writes eight levels down, and a mark
    // that has shrunk to nothing is a section that cannot be reached.
    expect(markLength(3)).toBe(8);
    expect(markLength(8)).toBe(8);
  });
});

describe('markThickness', () => {
  it('is a second channel for the same fact', () => {
    // Length alone is five pixels of difference per level in a column this
    // narrow; the thickness says the same thing in the other dimension.
    expect(markThickness(0)).toBe(4);
    expect(markThickness(1)).toBe(3);
    expect(markThickness(2)).toBe(2);
  });

  it('stops thinning before a mark becomes a hairline', () => {
    expect(markThickness(8)).toBe(2);
  });
});

describe('railLines', () => {
  it('counts the lines a note is written in, one or more', () => {
    expect(railLines('* One\nbody')).toBe(2);
    expect(railLines('')).toBe(1);
  });
});

describe('railBlocks', () => {
  /** A note with a heading, a two-line paragraph, a heading and one line. */
  const NOTE = ['* One', 'first', 'second', '', '* Two', 'third'].join('\n');

  it('draws a run of written lines as one block of its own length', () => {
    const blocks = railBlocks(NOTE, outline(0, 4), 50);

    // Two runs: the paragraph under the first heading, and the line under the
    // second. A blank line ends a run; a heading is not a run (it is a mark).
    expect(blocks.map((block) => [block.line, block.lines])).toEqual([
      [1, 2],
      [5, 1],
    ]);
    // Six lines on a fifty-pixel rail: a line is ten pixels, so the two-line
    // paragraph is twenty of them and starts where its first line is written.
    expect(blocks[0]?.at).toBeCloseTo(10);
    expect(blocks[0]?.height).toBeCloseTo(20);
  });

  it('steps a block in for each section it is written inside', () => {
    const nested: readonly OutlineEntry[] = [
      { anchor: 'one', title: 'One', level: 1, line: 0 },
      { anchor: 'two', title: 'Two', level: 2, line: 2 },
      { anchor: 'three', title: 'Three', level: 3, line: 4 },
    ];
    const blocks = railBlocks(['* One', 'top', '* Two', 'inside', '* Three', 'deep'].join('\n'), nested, 50);

    expect(blocks.map((block) => block.depth)).toEqual([0, 1, 2]);
    expect(blocks.map((block) => block.offset)).toEqual([
      BLOCK_GAP,
      BLOCK_GAP + BLOCK_INDENT,
      BLOCK_GAP + BLOCK_INDENT * 2,
    ]);
  });

  it('stops stepping in rather than walking out of the rail', () => {
    const deep: readonly OutlineEntry[] = Array.from({ length: 9 }, (_, index) => ({
      anchor: `a${String(index)}`,
      title: `S${String(index)}`,
      level: index + 1,
      line: index * 2,
    }));
    const text = deep.map((_, index) => `* S${String(index)}\nbody`).join('\n');

    // Eight levels down is more indent than a 48px rail has: the map keeps its
    // texture and stops where the column does.
    const deepest = railBlocks(text, deep, 100).at(7);
    expect(deepest?.offset).toBe(BLOCK_GAP + BLOCK_MAX_INDENT * BLOCK_INDENT);
  });

  it('keeps a single written line visible in a long note', () => {
    const text = ['* One', 'only line', ...Array.from({ length: 200 }, () => ''), '* Two'].join(
      '\n',
    );
    const blocks = railBlocks(text, outline(0, 202), 100);

    // One line of two hundred on a hundred-pixel rail is half a pixel: it is
    // drawn at the floor instead, because a line drawn as nothing is a line the
    // map says is not there.
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.height).toBe(BLOCK_MIN_HEIGHT);
  });

  it('draws nothing when the note has written nothing', () => {
    const text = ['* One', ...Array.from({ length: 200 }, () => ''), '* Two'].join('\n');
    const blocks = railBlocks(text, outline(0, 201), 100);

    // The heading is not a block, and there is nothing else written: the
    // emptiness of the note is what the map has to show.
    expect(blocks).toEqual([]);
  });

  it('draws nothing when there is nowhere to draw it', () => {
    expect(railBlocks(NOTE, outline(0, 4), 0)).toEqual([]);
  });
});

describe('previewShift', () => {
  it('leaves a card in the middle of the rail where it is', () => {
    expect(previewShift(400, 800, 60)).toBe(0);
  });

  it('slides a card at either end back inside the band', () => {
    // A mark on the note's first line would put half the card above the rail,
    // and one on the last line would put it past the foot of the window.
    expect(previewShift(0, 800, 60)).toBe(30);
    expect(previewShift(800, 800, 60)).toBe(-30);
  });

  it('centres a card that is taller than the rail it describes', () => {
    expect(previewShift(10, 40, 60)).toBe(10);
  });
});

describe('railMarks', () => {
  it('places a mark where its section is written in the note', () => {
    // A hundred-line note drawn on a hundred-pixel rail: a section's line is its
    // height, so the rail mirrors the document rather than the list of headings.
    expect(positions(outline(0, 50, 100), 101, 100)).toEqual([0, 50, 100]);
  });

  it('separates two sections the document writes on adjacent lines', () => {
    // Three sections in the first three lines of a long note want to be drawn on
    // top of each other; a lane is the least a pointer can be asked to aim at.
    expect(positions(outline(1, 2, 3), 101, 100)).toEqual([1, 1 + MARK_LANE, 1 + MARK_LANE * 2]);
  });

  it('keeps a run the document pushed past the foot inside the rail', () => {
    const drawn = positions(outline(90, 95, 99), 100, 100);

    // The last section is written on the last line, so the run has to move up
    // rather than be drawn over the edge.
    expect(drawn).toEqual([72, 86, 100]);
  });

  it('squeezes instead of overflowing when a note is mostly headings', () => {
    const drawn = positions(outline(0, 1, 2, 3, 4, 5), 101, 40);

    // Six marks in forty pixels is eight pixels apart: dense, and every section
    // still has its own place to click.
    expect(drawn).toEqual([0, 8, 16, 24, 32, 40]);
  });

  it('draws every mark of a note that is one line long', () => {
    expect(positions(outline(0, 0, 0), 1, 100)).toEqual([0, MARK_LANE, MARK_LANE * 2]);
  });

  it('draws nothing when there is no outline, or nowhere to draw it', () => {
    expect(railMarks([], 100, 100)).toEqual([]);
    expect(railMarks(outline(0, 1), 100, 0)).toEqual([]);
  });

  it('counts the lines a section runs for', () => {
    const marks = railMarks(outline(0, 20), 30, 100);

    // The first section runs to the next heading, and the last one to the end.
    expect(marks.map((mark) => mark.lines)).toEqual([20, 10]);
  });

  it('is the depth of a section that decides its mark, not its line', () => {
    const nested: readonly OutlineEntry[] = [
      { anchor: 'one', title: 'One', level: 1, line: 0 },
      { anchor: 'two', title: 'Two', level: 2, line: 50 },
      { anchor: 'three', title: 'Three', level: 5, line: 100 },
    ];

    expect(railMarks(nested, 101, 100).map((mark) => mark.depth)).toEqual([0, 1, 2]);
  });
});
