import { describe, expect, it } from 'vitest';
import { groupMaterialsByParagraph, paragraphAtLine } from './material-groups';

/** A line-bearing material, as the reference index reports it. */
const material = (line: number | null): { readonly line: number | null } => ({ line });

const TEXT = [
  'Opening paragraph',
  'continues here',
  '',
  '* Heading',
  'A second paragraph',
  '',
  '',
  'A third paragraph',
].join('\n');

describe('paragraphAtLine', () => {
  it('returns the paragraph number and its first line', () => {
    expect(paragraphAtLine(TEXT, 0)).toEqual({ number: 1, line: 0 });
    expect(paragraphAtLine(TEXT, 1)).toEqual({ number: 1, line: 0 });
    expect(paragraphAtLine(TEXT, 3)).toEqual({ number: 2, line: 3 });
    expect(paragraphAtLine(TEXT, 4)).toEqual({ number: 2, line: 3 });
    expect(paragraphAtLine(TEXT, 7)).toEqual({ number: 3, line: 7 });
  });

  it('has no paragraph for a blank or out-of-range line', () => {
    expect(paragraphAtLine(TEXT, 2)).toBeNull();
    expect(paragraphAtLine(TEXT, 5)).toBeNull();
    expect(paragraphAtLine(TEXT, -1)).toBeNull();
    expect(paragraphAtLine(TEXT, 99)).toBeNull();
  });
});

describe('groupMaterialsByParagraph', () => {
  it('keeps materials in reading order and groups those in one paragraph', () => {
    const grouped = groupMaterialsByParagraph(
      [material(7), material(0), material(4), material(1)],
      TEXT,
      TEXT.split('\n').length,
    );

    expect(grouped.groups.map((group) => group.paragraph)).toEqual([1, 2, 3]);
    expect(grouped.groups.map((group) => group.line)).toEqual([0, 3, 7]);
    expect(grouped.groups[0]?.items).toEqual([material(0), material(1)]);
    expect(grouped.groups[1]?.items).toEqual([material(4)]);
    expect(grouped.groups[2]?.items).toEqual([material(7)]);
    expect(grouped.paragraphs.at(4)).toEqual({ number: 2, line: 3 });
    expect(grouped.unanchored).toEqual([]);
  });

  it('counts missing, blank and out-of-range lines as unanchored', () => {
    const grouped = groupMaterialsByParagraph(
      [material(null), material(2), material(99), material(4)],
      TEXT,
      TEXT.split('\n').length,
    );

    expect(grouped.groups.map((group) => group.paragraph)).toEqual([2]);
    expect(grouped.unanchored).toEqual([material(null), material(2), material(99)]);
  });

  it('does not place a line the current document no longer has', () => {
    const grouped = groupMaterialsByParagraph([material(4)], TEXT, 4);

    expect(grouped.groups).toEqual([]);
    expect(grouped.unanchored).toEqual([material(4)]);
  });
});
