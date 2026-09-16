import { describe, expect, it } from 'vitest';
import { readDocumentProperties } from './properties.ts';

describe('readDocumentProperties', () => {
  it('reads the keywords a file declares', () => {
    const properties = readDocumentProperties('#+TITLE: Reading notes\n\nbody\n');

    expect(properties.get('TITLE')).toBe('Reading notes');
  });

  it('reads the drawer of every headline', () => {
    const properties = readDocumentProperties(
      [
        '#+TITLE: 2026-09-14',
        '',
        '* 09:15 Buy oat milk',
        '  :PROPERTIES:',
        '  :CAPTURED_APP: com.apple.Safari',
        '  :CAPTURED_WINDOW: 间隔重复 - 维基百科',
        '  :END:',
        '  - two litres',
      ].join('\n'),
    );

    // `ADR-0012` writes capture context into the entry's own drawer, which is
    // exactly what a `prop:` query needs to be able to find.
    expect(properties.get('CAPTURED_APP')).toBe('com.apple.Safari');
    expect(properties.get('CAPTURED_WINDOW')).toBe('间隔重复 - 维基百科');
    expect(properties.get('TITLE')).toBe('2026-09-14');
  });

  it('finds drawers under several headlines', () => {
    const properties = readDocumentProperties(
      [
        '* First',
        '  :PROPERTIES:',
        '  :ID: one',
        '  :END:',
        '* Second',
        '  :PROPERTIES:',
        '  :ID: two',
        '  :END:',
      ].join('\n'),
    );

    // One map per document, later occurrences winning: a document-level
    // question has one answer, and the last one Org would read is it.
    expect(properties.get('ID')).toBe('two');
  });

  it('keeps an empty value rather than dropping the key', () => {
    const properties = readDocumentProperties('* Note\n  :PROPERTIES:\n  :STATUS:\n  :END:\n');

    expect(properties.has('STATUS')).toBe(true);
    expect(properties.get('STATUS')).toBe('');
  });

  it('ignores a drawer that was never closed', () => {
    // An unterminated drawer is not usable Org, and guessing at it would be a
    // second opinion about text the user wrote by hand.
    const properties = readDocumentProperties('* Note\n  :PROPERTIES:\n  :ID: one\n');

    expect(properties.size).toBe(0);
  });

  it('does not mistake a source block for a keyword', () => {
    const properties = readDocumentProperties(
      ['#+BEGIN_SRC js', 'const a = 1;', '#+END_SRC', '#+NAME: sample'].join('\n'),
    );

    expect(properties.get('NAME')).toBe('sample');
    expect(properties.has('BEGIN_SRC')).toBe(false);
  });

  it('reports keys as written, so a caller compares case-insensitively', () => {
    const properties = readDocumentProperties('#+title: lowercase\n');

    expect(properties.get('title')).toBe('lowercase');
    expect(properties.has('TITLE')).toBe(false);
  });
});
