import { describe, expect, it } from 'vitest';
import { annotationAnchors, citationLabel } from './annotation-anchors';

describe('annotationAnchors', () => {
  it('orders placed material by line and numbers the rail', () => {
    const result = annotationAnchors(
      [
        { key: 'journal:entry', line: 8 },
        { key: 'note:source', line: 3 },
        { key: 'note:stale', line: 99 },
      ],
      10,
    );

    expect(result.anchored.map((item) => item.material.key)).toEqual([
      'note:source',
      'journal:entry',
    ]);
    expect(result.anchored.map((item) => item.number)).toEqual([1, 2]);
    expect(result.byLine.get(3)?.map((material) => material.key)).toEqual(['note:source']);
    expect(result.unanchored.map((item) => item.material.key)).toEqual(['note:stale']);
  });

  it('keeps materials on one line together and does not invent an anchor', () => {
    const result = annotationAnchors(
      [
        { key: 'note:a', line: 4 },
        { key: 'note:b', line: 4 },
        { key: 'note:unknown', line: null },
      ],
      5,
    );

    expect(result.byLine.get(4)).toHaveLength(2);
    expect(result.anchored.map((item) => item.number)).toEqual([1, 2]);
    expect(result.unanchored[0]?.line).toBeNull();
    expect(result.unanchored[0]?.number).toBeNull();
  });

  it('keeps the name the main document gave a citation', () => {
    const line =
      '见 [[orgdown://journal/entry-1][那条记录]] 和 [[orgdown://note/资料]]。';

    expect(citationLabel(line, { kind: 'journal', id: 'entry-1' }, '正文开头')).toBe(
      '那条记录',
    );
    expect(citationLabel(line, { kind: 'note', id: '资料' }, '资料')).toBe('资料');
  });
});
