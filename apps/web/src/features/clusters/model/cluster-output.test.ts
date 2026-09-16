import { describe, expect, it } from 'vitest';
import { boardOutput, outputHref } from './cluster-output';

describe('boardOutput', () => {
  it('resolves a named output to the file the workspace would give it', () => {
    /*
     * The board writes a *title* (`ADR-0132`); the workspace turns a title into
     * a file with one rule (`noteSlug`), so the output resolves without a second
     * registry — and the same line a person writes in Emacs works.
     */
    expect(boardOutput('第三章', null)).toEqual({
      title: '第三章',
      slug: '第三章',
      producer: null,
    });
    expect(boardOutput('  Chapter Three  ', undefined)).toEqual({
      title: 'Chapter Three',
      slug: 'chapter-three',
      producer: null,
    });
  });

  it('says a board that names nothing has no output', () => {
    // Which is a state, not an error: the file appears when there is something
    // to put in it.
    expect(boardOutput(null, null)).toBeNull();
    expect(boardOutput(undefined, undefined)).toBeNull();
    expect(boardOutput('   ', null)).toBeNull();
  });

  it('carries the plugin that produces the output, when the board names one', () => {
    /*
     * `#+OUTPUT_BY:` is a plugin id, kept as the file spells it (`ADR-0141`):
     * the board remembers a plugin that is not installed, because the decision
     * belongs to the person who wrote the line, not to what happens to be on
     * this machine today.
     */
    expect(boardOutput('第三章', 'word-count')).toEqual({
      title: '第三章',
      slug: '第三章',
      producer: 'word-count',
    });
    // Whitespace is the same as saying nothing: `null` is the agent pass.
    expect(boardOutput('第三章', '   ')?.producer).toBeNull();
  });

  it('ignores a producer on a board that names no output', () => {
    // The line is about what the workbench is for; with nothing to make there is
    // nothing for a plugin to produce.
    expect(boardOutput(null, 'word-count')).toBeNull();
    expect(boardOutput('  ', 'word-count')).toBeNull();
  });
});

describe('outputHref', () => {
  it('addresses the note, escaped like every other note address', () => {
    expect(outputHref('第三章')).toBe(`/notes/${encodeURIComponent('第三章')}`);
  });
});
