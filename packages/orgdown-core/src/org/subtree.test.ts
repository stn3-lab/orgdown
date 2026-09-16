import { describe, expect, it } from 'vitest';
import { subtreeAt } from './subtree.ts';

const DOCUMENT = [
  '#+TITLE: Meeting notes',
  '',
  '* Standup',
  '  we agreed on Tuesday',
  '** Blockers',
  '  the build is red',
  '* Retro',
  '  went well',
].join('\n');

describe('subtreeAt', () => {
  it('takes a heading and everything under it, and stops at its sibling', () => {
    const section = subtreeAt(DOCUMENT, 2);

    expect(section?.title).toBe('Standup');
    expect(section?.level).toBe(1);
    expect(section?.lines).toEqual([
      '* Standup',
      '  we agreed on Tuesday',
      '** Blockers',
      '  the build is red',
    ]);
  });

  it('answers with the innermost heading, so a nested section exports alone', () => {
    // The cursor is inside `** Blockers`, which is inside `* Standup` as well.
    expect(subtreeAt(DOCUMENT, 5)?.lines).toEqual(['** Blockers', '  the build is red']);
  });

  it('works from any line of the section, not only its headline', () => {
    expect(subtreeAt(DOCUMENT, 3)?.title).toBe('Standup');
    expect(subtreeAt(DOCUMENT, 4)?.title).toBe('Blockers');
  });

  it('runs to the end of the document for the last section', () => {
    expect(subtreeAt(DOCUMENT, 6)?.lines).toEqual(['* Retro', '  went well']);
  });

  it('has nothing to say about a line above the first heading', () => {
    // A preamble is not a section, and inventing one would export the whole
    // file under a title nobody wrote.
    expect(subtreeAt(DOCUMENT, 0)).toBeNull();
    expect(subtreeAt(DOCUMENT, 1)).toBeNull();
    expect(subtreeAt(DOCUMENT, -1)).toBeNull();
  });

  it('returns the text byte for byte, blank lines and all', () => {
    const content = ['* A', '', '  spaced   out', '', '', '* B', 'b'].join('\n');

    expect(subtreeAt(content, 0)?.lines).toEqual(['* A', '', '  spaced   out', '', '']);
  });

  it('reads a section inside a note body the way the editor shows it', () => {
    // Notes hand this function the body, which is already offset for them.
    const body = ['* One', 'first', '* Two', 'second', '', '* Three', 'third'].join('\n');

    expect(subtreeAt(body, 1)?.lines).toEqual(['* One', 'first']);
    expect(subtreeAt(body, 3)?.lines).toEqual(['* Two', 'second', '']);
  });
});
