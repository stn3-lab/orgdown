import { describe, expect, it } from 'vitest';
import {
  alignTable,
  displayWidth,
  isTableRule,
  markdownTableRow,
  markdownTableRule,
  tableCells,
  tableRule,
} from './tables.ts';

describe('tableCells', () => {
  it('reads a row', () => {
    expect(tableCells('| Name   | Age | Score |')).toEqual(['Name', 'Age', 'Score']);
    expect(tableCells('  | Left   | Center   | Right |')).toEqual(['Left', 'Center', 'Right']);
  });

  it('keeps empty cells, which are cells', () => {
    expect(tableCells('| a || c |')).toEqual(['a', '', 'c']);
  });

  it('accepts a row whose last pipe was left off', () => {
    expect(tableCells('| a | b')).toEqual(['a', 'b']);
  });

  it('reports lines that are not rows', () => {
    expect(tableCells('just prose')).toBeNull();
    expect(tableCells('|--+--|')).toEqual(['--+--']);
  });
});

describe('tableRule', () => {
  it('reads the separators Org writes, where columns are joined by +', () => {
    expect(tableRule('|--------+-----+-------|')).toEqual(['default', 'default', 'default']);
    expect(tableRule('|:-------|:--------:|------:|')).toEqual(['left', 'center', 'right']);
    expect(isTableRule('|---|---|')).toBe(true);
  });

  it('reports a data row as a row, not a rule', () => {
    expect(tableRule('| Alice | 30 | 95 |')).toBeNull();
    expect(isTableRule('| Alice | 30 | 95 |')).toBe(false);
  });
});

describe('markdown table output', () => {
  it('rebuilds the rule the way Markdown wants it', () => {
    // Org joins columns with `+` and Markdown does not, and a rule of one dash
    // is not a rule there at all — so the line is rebuilt, never translated.
    expect(markdownTableRule(['default', 'default', 'default'])).toBe('| --- | --- | --- |');
    expect(markdownTableRule(['left', 'center', 'right'])).toBe('| :--- | :---: | ---: |');
    expect(markdownTableRule([])).toBeNull();
  });

  it('writes a row', () => {
    expect(markdownTableRow(['Alice', '30'])).toBe('| Alice | 30 |');
    expect(markdownTableRow([])).toBeNull();
  });
});

describe('displayWidth', () => {
  it('counts the characters that take two cells', () => {
    expect(displayWidth('abc')).toBe(3);
    expect(displayWidth('周五')).toBe(4);
    expect(displayWidth('a周')).toBe(3);
  });
});

describe('alignTable', () => {
  const table = ['| Name  | Age |', '|-------+-----|', '| Alice | 30 |'].join('\n');

  it('lines the columns up and puts the caret in the next cell', () => {
    // The caret is in the first row's first cell, so Tab tidies the table and
    // walks to the next cell of that row.
    const aligned = alignTable(table, { line: 0, column: 3 });

    expect(aligned?.text).toBe(
      // The rule is rebuilt from the widest cell in each column, not copied.
      ['| Name  | Age |', '|-----+---|', '| Alice | 30  |'].join('\n'),
    );
    expect(aligned?.caret).toEqual({ line: 0, column: 10 });
  });

  it('is idempotent, because lining up an aligned table changes nothing', () => {
    const once = alignTable(table, { line: 0, column: 3 });
    const twice = alignTable(once?.text ?? '', { line: 0, column: 3 });

    expect(twice?.text).toBe(once?.text);
  });

  it('adds a row when Tab is pressed in the last cell of the last row', () => {
    const aligned = alignTable(table, { line: 2, column: 12 });

    expect(aligned?.text.split('\n')).toHaveLength(4);
    expect(aligned?.text.split('\n')[3]).toBe('|       |     |');
    // And the caret is inside the new row's first cell, ready to type.
    expect(aligned?.caret).toEqual({ line: 3, column: 2 });
  });

  it('walks back with Shift-Tab', () => {
    const aligned = alignTable(table, { line: 2, column: 12 }, -1);

    expect(aligned?.caret.line).toBe(2);
    expect(aligned?.caret.column).toBe(2);
  });

  it('aligns to display width, so a table of Chinese is straight', () => {
    const aligned = alignTable(['| 名字 | 年龄 |', '|--+--|', '| 张三 | 3 |'].join('\n'), {
      line: 0,
      column: 2,
    });

    // 名字 and 张三 are four cells wide, 年龄 and 3 are four and one.
    expect(aligned?.text.split('\n')).toEqual([
      '| 名字 | 年龄 |',
      '|----+----|',
      '| 张三 | 3    |',
    ]);
  });

  it('keeps the alignment a column declared', () => {
    const aligned = alignTable(
      ['| Left | Center | Right |', '|:--|:-:|--:|', '| a | b | c |'].join('\n'),
      { line: 0, column: 3 },
    );

    expect(aligned?.text.split('\n')[1]).toBe('|:----+:------:+-----:|');
  });

  it('knows when the caret is not in a table', () => {
    expect(alignTable('just prose', { line: 0, column: 0 })).toBeNull();
    expect(alignTable(table, { line: 9, column: 0 })).toBeNull();
  });
});
