import { describe, expect, it } from 'vitest';
import {
  drawerNameOf,
  drawerProperties,
  findDrawers,
  isDrawerEnd,
  parseDrawerProperty,
} from './drawers.ts';

describe('drawerNameOf', () => {
  it('reads the name of a drawer a line opens', () => {
    expect(drawerNameOf(':PROPERTIES:')).toBe('PROPERTIES');
    expect(drawerNameOf('  :LOGBOOK:  ')).toBe('LOGBOOK');
  });

  it('does not read a property line as a drawer', () => {
    /*
     * `:Note: something` is a property: reading it as an opening would swallow
     * every line after it, which is exactly the mistake the exporter's own test
     * corpus once caught.
     */
    expect(drawerNameOf(':Note: something')).toBeNull();
    expect(drawerNameOf(':ID:abc')).toBeNull();
  });

  it('does not read a close as an opening', () => {
    expect(drawerNameOf(':END:')).toBeNull();
    expect(drawerNameOf(':end:')).toBeNull();
  });

  it('wants the whole line', () => {
    expect(drawerNameOf('prose :PROPERTIES:')).toBeNull();
  });
});

describe('isDrawerEnd', () => {
  it('closes case-insensitively, as Org does', () => {
    expect(isDrawerEnd(':END:')).toBe(true);
    expect(isDrawerEnd('  :End: ')).toBe(true);
    expect(isDrawerEnd(':ENDING:')).toBe(false);
    expect(isDrawerEnd('text :END:')).toBe(false);
  });
});

describe('findDrawers', () => {
  it('reports a drawer and the lines it spans', () => {
    const content = ['* TODO Ship it', '  :LOGBOOK:', '  - did a thing', '  :END:', 'prose'].join(
      '\n',
    );

    expect(findDrawers(content)).toEqual([{ name: 'LOGBOOK', startLine: 1, endLine: 3 }]);
  });

  it('reads several drawers in one document', () => {
    const content = [
      '* Heading',
      ':PROPERTIES:',
      ':ID: x',
      ':END:',
      '',
      ':LOGBOOK:',
      ':END:',
    ].join('\n');

    expect(findDrawers(content)).toEqual([
      { name: 'PROPERTIES', startLine: 1, endLine: 3 },
      { name: 'LOGBOOK', startLine: 5, endLine: 6 },
    ]);
  });

  it('treats an opening inside a drawer as text', () => {
    // Drawers do not nest; a logbook that mentions `:Note:` is still one drawer.
    const content = [':LOGBOOK:', ':Note:', 'a note to self', ':END:'].join('\n');

    expect(findDrawers(content)).toEqual([{ name: 'LOGBOOK', startLine: 0, endLine: 3 }]);
  });

  it('reports an unfinished drawer instead of hiding it', () => {
    // What it means is the caller's business: the exporter renders it to the end
    // of the file, and the editor leaves it alone.
    expect(findDrawers([':LOGBOOK:', 'no end in sight'].join('\n'))).toEqual([
      { name: 'LOGBOOK', startLine: 0, endLine: null },
    ]);
  });

  it('finds nothing in ordinary prose', () => {
    expect(findDrawers('just a thought\n\n: and a colon')).toEqual([]);
  });
});

describe('parseDrawerProperty', () => {
  it('reads a key and its value', () => {
    expect(parseDrawerProperty(':CUSTOM_ID: schedule')).toEqual({
      key: 'CUSTOM_ID',
      value: 'schedule',
    });
    // Indented, as a property inside a heading is written.
    expect(parseDrawerProperty('  :OWNER: 我 ')).toEqual({ key: 'OWNER', value: '我' });
  });

  it('reads a key with nothing after it as an empty value', () => {
    // Org allows it, and a caller that turned it into "not a property" would
    // drop a line the file contains.
    expect(parseDrawerProperty(':ID:')).toEqual({ key: 'ID', value: '' });
  });

  it('is not a property when there are no colons to delimit it', () => {
    expect(parseDrawerProperty(':END:')).toEqual({ key: 'END', value: '' });
    expect(parseDrawerProperty('CLOCK: [2026-09-14 Mon 09:00]')).toBeNull();
    expect(parseDrawerProperty('正文')).toBeNull();
    expect(parseDrawerProperty('')).toBeNull();
  });
});

describe('drawerProperties', () => {
  it('reads the properties between the delimiters, in order', () => {
    const lines = [
      '* 标题',
      ':PROPERTIES:',
      ':CUSTOM_ID: schedule',
      ':OWNER: 我',
      ':END:',
      '正文',
    ];

    expect(drawerProperties(lines, { startLine: 1, endLine: 4 })).toEqual([
      { lineIndex: 2, key: 'CUSTOM_ID', value: 'schedule' },
      { lineIndex: 3, key: 'OWNER', value: '我' },
    ]);
  });

  it('has nothing to return for a drawer that holds nothing', () => {
    expect(
      drawerProperties([':PROPERTIES:', ':END:'], { startLine: 0, endLine: 1 }),
    ).toEqual([]);
  });

  it('reads a drawer that was never closed to the end of the document', () => {
    // An unclosed drawer runs to the end of the file; that is what the rest of
    // the application means by an unclosed drawer too.
    expect(
      drawerProperties([':PROPERTIES:', ':ID: abc'], { startLine: 0, endLine: null }),
    ).toEqual([{ lineIndex: 1, key: 'ID', value: 'abc' }]);
  });
});
