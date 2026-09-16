import { describe, expect, it } from 'vitest';
import {
  formatTodoKeywords,
  isTodoKeywordSet,
  readTodoKeywords,
  setTodoKeywords,
} from './keywords';

describe('formatTodoKeywords', () => {
  it('writes the line the reader accepts', () => {
    expect(formatTodoKeywords({ open: ['TODO'], done: ['DONE'] })).toBe('#+TODO: TODO | DONE');
    expect(
      formatTodoKeywords({ open: ['TODO', 'NEXT', 'WAITING'], done: ['DONE', 'CANCELLED'] }),
    ).toBe('#+TODO: TODO NEXT WAITING | DONE CANCELLED');
  });
});

describe('isTodoKeywordSet', () => {
  it('refuses a set that could not be read back', () => {
    // No open keyword means no task in the document; a keyword with a space in
    // it would come back as two keywords; a repeat would be two names for one.
    expect(isTodoKeywordSet({ open: [], done: ['DONE'] })).toBe(false);
    expect(isTodoKeywordSet({ open: ['TO DO'], done: ['DONE'] })).toBe(false);
    expect(isTodoKeywordSet({ open: ['TODO'], done: ['TODO'] })).toBe(false);
    expect(isTodoKeywordSet({ open: ['TODO'], done: [] })).toBe(true);
    expect(isTodoKeywordSet({ open: ['TODO'], done: ['DONE'] })).toBe(true);
  });
});

describe('setTodoKeywords', () => {
  it('replaces a declaration where it is, in whichever spelling', () => {
    // The line is a setting: rewriting it in place rather than moving it keeps
    // the rest of somebody's file where they left it.
    expect(setTodoKeywords('#+TODO: TODO | DONE\n\n* TODO a\n', { open: ['A'], done: ['B'] })).toBe(
      '#+TODO: A | B\n\n* TODO a\n',
    );
    expect(
      setTodoKeywords('#+SEQ_TODO: TODO | DONE\n* heading\n', { open: ['NEXT'], done: ['DONE'] }),
    ).toBe('#+SEQ_TODO: NEXT | DONE\n* heading\n');
  });

  it('writes one above the first heading when the document declares nothing', () => {
    expect(setTodoKeywords('#+TITLE: Notes\n\n* TODO write\n', { open: ['NEXT'], done: ['DONE'] })).toBe(
      '#+TITLE: Notes\n#+TODO: NEXT | DONE\n\n* TODO write\n',
    );
    // No header either: a setting goes in front of the content it is about.
    expect(setTodoKeywords('a paragraph\nand more\n', { open: ['TODO'], done: ['DONE'] })).toBe(
      '#+TODO: TODO | DONE\na paragraph\nand more\n',
    );
  });

  it('leaves the text exactly as it was when the set cannot be declared', () => {
    const content = '#+TODO: TODO | DONE\n* TODO a\n';

    expect(setTodoKeywords(content, { open: [], done: ['DONE'] })).toBe(content);
    expect(setTodoKeywords(content, { open: ['TO DO'], done: ['DONE'] })).toBe(content);
  });

  it('round-trips through the reader', () => {
    // The writer and the reader are one format, so what this writes is what the
    // task list, the board and the highlighting read.
    const written = setTodoKeywords('* TODO a\n', {
      open: ['TODO', 'NEXT', 'WAITING'],
      done: ['DONE'],
    });

    expect(readTodoKeywords(written)).toEqual({
      open: ['TODO', 'NEXT', 'WAITING'],
      done: ['DONE'],
    });
  });

  it('does not touch the keywords already written in the file', () => {
    // Dropping a keyword that headings still use is a decision about those
    // headings; this edits the declaration and nothing else — and puts the
    // declaration in front of the content, where a setting belongs.
    const content = '* TODO a\n* WAITING b\n';

    expect(setTodoKeywords(content, { open: ['TODO'], done: ['DONE'] })).toBe(
      '#+TODO: TODO | DONE\n* TODO a\n* WAITING b\n',
    );
  });
});
