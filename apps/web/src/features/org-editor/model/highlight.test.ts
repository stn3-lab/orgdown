import { describe, expect, it } from 'vitest';
import { collectTokenRanges } from './highlight';

describe('collectTokenRanges', () => {
  it('reports absolute offsets on the first line', () => {
    expect(collectTokenRanges('* Heading')).toEqual([{ from: 0, to: 1, kind: 'heading' }]);
  });

  it('accounts for the lines above', () => {
    // "one\n" is four characters, so the heading marker starts at 4.
    expect(collectTokenRanges('one\n* Heading')).toEqual([{ from: 4, to: 5, kind: 'heading' }]);
  });

  it('points at the characters it claims to', () => {
    const text = 'notes\n- [ ] buy milk #shopping';
    const ranges = collectTokenRanges(text);

    // Slicing the document by the reported offsets must give the tokens back.
    expect(ranges.map((range) => text.slice(range.from, range.to))).toEqual([
      '[ ]',
      '#shopping',
    ]);
  });

  it('handles an empty document', () => {
    expect(collectTokenRanges('')).toEqual([]);
  });

  it('returns ranges in ascending order, which is what a decoration set needs', () => {
    const ranges = collectTokenRanges('* TODO [#A] read [[https://example.com][docs]] :work:');

    for (let index = 1; index < ranges.length; index += 1) {
      expect(ranges[index].from).toBeGreaterThanOrEqual(ranges[index - 1].to);
    }
  });

  it('paints the states the file declares, not the two it started with', () => {
    /*
     * `#+TODO: NEXT WAITING | DONE` is the document saying what its states are
     * (`ADR-0024`), and the task list already reads it that way. The editor is the
     * other place a state is visible, so it has to agree with the file.
     */
    const text = ['#+TODO: NEXT WAITING | DONE', '* NEXT 接手这件事', '* DONE 已经做完'].join('\n');
    const painted = collectTokenRanges(text)
      .map((range) => text.slice(range.from, range.to))
      .filter((word) => word === 'NEXT' || word === 'WAITING' || word === 'DONE');

    expect(painted).toEqual(['NEXT', 'DONE']);
  });

  it('keeps TODO and DONE when the file declares nothing', () => {
    // The default is Org's own pair, so an Inbox entry with a `TODO` headline is
    // a task without anybody configuring anything.
    const text = '* TODO buy milk';

    expect(
      collectTokenRanges(text)
        .map((range) => text.slice(range.from, range.to))
        .includes('TODO'),
    ).toBe(true);
  });
});
