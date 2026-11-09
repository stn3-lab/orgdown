import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorState, Text } from '@codemirror/state';
import { adjacentCoveredRange, type CoveredRange } from './block-navigation';

afterEach(() => {
  vi.restoreAllMocks();
});

const tableLines = (count: number): { readonly text: string; readonly blocks: readonly CoveredRange[] } => {
  const lines: string[] = [];
  const blocks: CoveredRange[] = [];
  for (let index = 0; index < count; index += 1) {
    lines.push(`paragraph ${String(index)}`, '', '| name | value |', '|------+-------|', '| one | 1 |', '');
  }
  const doc = EditorState.create({ doc: lines.join('\n') }).doc;
  for (let line = 3; line <= lines.length; line += 6) {
    blocks.push({ from: doc.line(line).from, to: doc.line(line + 2).to });
  }
  return { text: lines.join('\n'), blocks };
};

describe('adjacentCoveredRange', () => {
  it('selects the nearest block across blank lines', () => {
    const { text, blocks } = tableLines(200);
    const doc = Text.of(text.split('\n'));

    expect(adjacentCoveredRange(doc, doc.line(1), blocks, 1)).toEqual(blocks[0]);
    expect(adjacentCoveredRange(doc, doc.line(7), blocks, -1)).toEqual(blocks[0]);
  });

  it('stops at prose instead of looking for a farther blank gap', () => {
    const text = ['paragraph', 'prose between', '', '| name | value |', '| one | 1 |'].join('\n');
    const doc = Text.of(text.split('\n'));
    const block = { from: doc.line(4).from, to: doc.line(5).to };

    expect(adjacentCoveredRange(doc, doc.line(1), [block], 1)).toBeNull();
  });

  it('reads only the one candidate gap, not every later block', () => {
    const { text, blocks } = tableLines(500);
    const doc = Text.of(text.split('\n'));
    const sliceString = vi.fn((from: number, to: number) => doc.sliceString(from, to));
    const measured = { sliceString } as unknown as Text;

    expect(adjacentCoveredRange(measured, doc.line(1), blocks, 1)).toEqual(blocks[0]);
    expect(sliceString).toHaveBeenCalledTimes(1);
  });
});
