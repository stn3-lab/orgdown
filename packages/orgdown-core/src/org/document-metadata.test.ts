import { describe, expect, it } from 'vitest';
import {
  insertDocumentMetadata,
  readDocumentMetadata,
  setDocumentMetadataValue,
} from './document-metadata.ts';

describe('readDocumentMetadata', () => {
  it('keeps document and heading keywords in their source order', () => {
    const metadata = readDocumentMetadata(
      [
        '#+TITLE: A title',
        '#+SUBTITLE: A subtitle',
        '#+CUSTOM: before',
        '',
        '* First',
        '#+CUSTOM: inside',
        '',
        '* Second',
        '#+DEEP: value',
      ].join('\n'),
    );

    expect(metadata.entries.map((entry) => entry.kind === 'keyword' && entry.key)).toEqual([
      'CUSTOM',
      'CUSTOM',
      'DEEP',
    ]);
    expect(metadata.entries[0]?.scope.kind).toBe('document');
    expect(metadata.entries[1]?.scope).toMatchObject({
      kind: 'heading',
      headingLine: 4,
      title: 'First',
    });
    expect(metadata.entries[2]?.scope).toMatchObject({
      kind: 'heading',
      headingLine: 7,
      title: 'Second',
    });
  });

  it('keeps repeated properties, their order and their source lines', () => {
    const metadata = readDocumentMetadata(
      ['* One', ':PROPERTIES:', ':ID: first', ':ID: second', ':END:'].join('\n'),
    );
    const drawer = metadata.entries[0];

    expect(drawer).toMatchObject({
      kind: 'drawer',
      name: 'PROPERTIES',
      startLine: 1,
      endLine: 4,
      closed: true,
    });
    expect(drawer?.kind === 'drawer' ? drawer.properties : []).toEqual([
      { key: 'ID', value: 'first', lineIndex: 2 },
      { key: 'ID', value: 'second', lineIndex: 3 },
    ]);
  });

  it('reports an unknown drawer instead of hiding it', () => {
    const metadata = readDocumentMetadata(
      ['* One', ':CUSTOM:', ':WHATEVER: kept', ':END:'].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'drawer',
        name: 'CUSTOM',
        raw: ':CUSTOM:\n:WHATEVER: kept\n:END:',
      }),
    ]);
  });

  it('reports an unclosed drawer without indexing its contents as keywords', () => {
    const metadata = readDocumentMetadata(
      ['* One', ':LOGBOOK:', '- State changed', '#+NOT_A_KEYWORD: inside'].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'drawer',
        name: 'LOGBOOK',
        closed: false,
        endLine: null,
        lastLine: 3,
      }),
    ]);
  });

  it('does not read keywords inside source blocks or affiliated keywords', () => {
    const metadata = readDocumentMetadata(
      [
        '#+CAPTION: A caption',
        '#+ATTR_HTML: :class wide',
        '#+INCLUDE: "part.org"',
        '#+BEGIN_SRC org',
        '#+CUSTOM: code',
        '#+END_SRC',
        '#+CUSTOM: document',
      ].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'keyword',
        key: 'BEGIN_SRC',
        line: 3,
        value: 'org',
        owner: { line: 3, kind: 'block' },
      }),
      expect.objectContaining({
        kind: 'keyword',
        key: 'END_SRC',
        line: 5,
        value: '',
        editable: false,
        owner: { line: 3, kind: 'block' },
      }),
      expect.objectContaining({ kind: 'keyword', key: 'CUSTOM', value: 'document' }),
    ]);
  });

  it('keeps comments and calls out directives they switch off', () => {
    const metadata = readDocumentMetadata(
      [
        '# export setup',
        '# #+STARTUP: overview',
        '#+AUTHOR: San',
        '',
        '* Notes',
        '# a body comment',
      ].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'comment',
        line: 0,
        text: 'export setup',
        disabledDirective: false,
        raw: '# export setup',
      }),
      expect.objectContaining({
        kind: 'comment',
        line: 1,
        text: '#+STARTUP: overview',
        disabledDirective: true,
      }),
      expect.objectContaining({ kind: 'keyword', key: 'AUTHOR' }),
      expect.objectContaining({ kind: 'comment', line: 5, text: 'a body comment' }),
    ]);
  });

  it('treats the contiguous structural prefix as one preamble', () => {
    const metadata = readDocumentMetadata(
      [
        '# export setup',
        ':PROPERTIES:',
        ':ID: document',
        ':END:',
        '#+TITLE: A title',
        '#+AUTHOR: San',
        '# #+OPTIONS: toc:3',
        '',
        '* Notes',
        'body',
      ].join('\n'),
    );

    expect(metadata.preamble).toEqual({
      startLine: 0,
      endLine: 7,
      lineCount: 7,
      itemCount: 2,
      commentCount: 2,
    });
  });

  it('stops the preamble at prose, an include or a block marker', () => {
    expect(readDocumentMetadata('# comment\nprose').preamble).toMatchObject({
      endLine: 1,
      lineCount: 1,
    });
    expect(
      readDocumentMetadata(['#+AUTHOR: San', '#+INCLUDE: "part.org"'].join('\n')).preamble,
    ).toMatchObject({ endLine: 1, lineCount: 1 });
    expect(
      readDocumentMetadata(['#+AUTHOR: San', '#+BEGIN_SRC org', 'body'].join('\n')).preamble,
    ).toMatchObject({ endLine: 1, lineCount: 1 });
    expect(readDocumentMetadata('prose\n# comment').preamble).toBeNull();
  });

  it('does not read comments inside blocks as document information', () => {
    const metadata = readDocumentMetadata(
      ['#+BEGIN_SRC org', '# hidden', '#+END_SRC', '# visible'].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'keyword',
        key: 'BEGIN_SRC',
        line: 0,
        value: 'org',
        owner: { line: 0, kind: 'block' },
      }),
      expect.objectContaining({
        kind: 'keyword',
        key: 'END_SRC',
        line: 2,
        editable: false,
      }),
      expect.objectContaining({ kind: 'comment', line: 3, text: 'visible' }),
    ]);
  });

  it('assigns affiliated keywords to the next image or table', () => {
    const metadata = readDocumentMetadata(
      [
        '* Figures',
        '#+DOWNLOAD: screenshot',
        '[[file:images/shot.png]]',
        '',
        '#+TABLE: results',
        '| a | b |',
        '|---+---|',
        '| 1 | 2 |',
      ].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'keyword',
        key: 'DOWNLOAD',
        line: 1,
        owner: { line: 2, kind: 'image' },
      }),
      expect.objectContaining({
        kind: 'keyword',
        key: 'TABLE',
        line: 4,
        owner: { line: 5, kind: 'table' },
      }),
    ]);
  });

  it('does not assign a component property across prose or a heading', () => {
    const metadata = readDocumentMetadata(
      [
        '#+DOWNLOAD: stale',
        'This paragraph ends the affiliated run.',
        '[[file:images/later.png]]',
        '* Another section',
        '#+TABLE: stale table',
        'prose before the table',
        '| a | b |',
      ].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({ kind: 'keyword', key: 'DOWNLOAD' }),
      expect.objectContaining({ kind: 'keyword', key: 'TABLE' }),
    ]);
    expect(
      metadata.entries.map((entry) =>
        entry.kind === 'keyword' ? entry.owner : undefined,
      ),
    ).toEqual([undefined, undefined]);
  });

  it('assigns a block argument to the block that carries it', () => {
    const metadata = readDocumentMetadata(
      ['* Code', '#+BEGIN_SRC python :results output', 'print(1)', '#+END_SRC'].join('\n'),
    );

    expect(metadata.entries).toEqual([
      expect.objectContaining({
        kind: 'keyword',
        key: 'BEGIN_SRC',
        line: 1,
        value: 'python :results output',
        owner: { line: 1, kind: 'block' },
      }),
      expect.objectContaining({
        kind: 'keyword',
        key: 'END_SRC',
        line: 3,
        value: '',
        editable: false,
        owner: { line: 1, kind: 'block' },
      }),
    ]);
  });
});

describe('setDocumentMetadataValue', () => {
  it('patches one keyword value and leaves its casing, spacing and order alone', () => {
    const text = [
      '#+TITLE: A title',
      '#+Custom:   before',
      '#+AUTHOR: San',
      '',
      '* One',
      '#+Custom: inside',
    ].join('\n');

    const next = setDocumentMetadataValue(text, 1, 'after');

    expect(next).toBe(
      [
        '#+TITLE: A title',
        '#+Custom:   after',
        '#+AUTHOR: San',
        '',
        '* One',
        '#+Custom: inside',
      ].join('\n'),
    );
    expect(readDocumentMetadata(next ?? '').entries.map((entry) => entry.kind === 'keyword' && entry.value))
      .toEqual(['after', 'San', 'inside']);
  });

  it('patches one repeated drawer property without touching its sibling', () => {
    const text = ['* One', ':PROPERTIES:', ':ID: first', ':ID: second', ':END:'].join('\n');

    const next = setDocumentMetadataValue(text, 3, 'changed');

    expect(next).toBe(
      ['* One', ':PROPERTIES:', ':ID: first', ':ID: changed', ':END:'].join('\n'),
    );
  });

  it('clears a field without leaving the keyword separator behind', () => {
    expect(setDocumentMetadataValue('#+AUTHOR:   San', 0, '   ')).toBe('#+AUTHOR:');
    expect(setDocumentMetadataValue([':PROPERTIES:', ':AUTHOR:   San', ':END:'].join('\n'), 1, ''))
      .toBe([':PROPERTIES:', ':AUTHOR:', ':END:'].join('\n'));
  });

  it('refuses prose and a drawer opening line', () => {
    const text = ['prose', ':PROPERTIES:', ':ID: one', ':END:', '# note'].join('\n');

    expect(setDocumentMetadataValue(text, 0, 'changed')).toBeNull();
    expect(setDocumentMetadataValue(text, 1, 'changed')).toBeNull();
    expect(setDocumentMetadataValue(text, 4, 'changed')).toBeNull();
  });

  it('folds line breaks into one editable value line', () => {
    expect(setDocumentMetadataValue('#+AUTHOR: San', 0, 'One\nTwo')).toBe('#+AUTHOR: One Two');
  });

  it('keeps CRLF line endings when changing a value', () => {
    expect(setDocumentMetadataValue('#+AUTHOR: San\r\n\r\nbody', 0, 'Ada')).toBe(
      '#+AUTHOR: Ada\r\n\r\nbody',
    );
  });

  it('edits a block argument without changing the block name', () => {
    const text = ['#+BEGIN_SRC python :results output', 'print(1)', '#+END_SRC'].join('\n');

    expect(setDocumentMetadataValue(text, 0, 'typescript :exports both')).toBe(
      ['#+BEGIN_SRC typescript :exports both', 'print(1)', '#+END_SRC'].join('\n'),
    );
  });

  it('refuses to edit a closing block marker that has no value', () => {
    const text = ['#+BEGIN_SRC python', 'print(1)', '#+END_SRC'].join('\n');

    expect(setDocumentMetadataValue(text, 2, 'ignored')).toBeNull();
  });
});

describe('insertDocumentMetadata', () => {
  it('adds a document field at the end of the file header', () => {
    const text = [
      '#+TITLE: A title',
      '#+AUTHOR: San',
      '',
      '* Notes',
      'body',
    ].join('\n');
    const documentScope = readDocumentMetadata(text).scopes[0];
    if (documentScope === undefined) {
      throw new Error('expected a document scope');
    }

    const insertion = insertDocumentMetadata(text, documentScope, 'language', 'en');

    expect(insertion).toEqual({
      text: [
        '#+TITLE: A title',
        '#+AUTHOR: San',
        '#+LANGUAGE: en',
        '',
        '* Notes',
        'body',
      ].join('\n'),
      line: 2,
    });
  });

  it('keeps CRLF line endings when inserting a field', () => {
    const text = ['#+AUTHOR: San', '', '* Notes', 'body'].join('\r\n');
    const documentScope = readDocumentMetadata(text).scopes[0];
    if (documentScope === undefined) {
      throw new Error('expected a document scope');
    }

    expect(insertDocumentMetadata(text, documentScope, 'LANGUAGE', 'en')?.text).toBe(
      ['#+AUTHOR: San', '#+LANGUAGE: en', '', '* Notes', 'body'].join('\r\n'),
    );
  });

  it('adds a heading field inside the existing properties drawer', () => {
    const text = [
      '* Notes',
      '  :PROPERTIES:',
      '  :ID: one',
      '  :END:',
      '',
      'body',
    ].join('\n');
    const headingScope = readDocumentMetadata(text).scopes[1];
    if (headingScope === undefined) {
      throw new Error('expected a heading scope');
    }

    const insertion = insertDocumentMetadata(text, headingScope, 'STATUS', 'draft');

    expect(insertion).toEqual({
      text: [
        '* Notes',
        '  :PROPERTIES:',
        '  :ID: one',
        '  :STATUS: draft',
        '  :END:',
        '',
        'body',
      ].join('\n'),
      line: 3,
    });
  });

  it('creates a heading drawer after a planning line', () => {
    const text = [
      '* TODO Notes',
      '  DEADLINE: <2026-11-08 Sun>',
      '',
      'body',
    ].join('\n');
    const headingScope = readDocumentMetadata(text).scopes[1];
    if (headingScope === undefined) {
      throw new Error('expected a heading scope');
    }

    const insertion = insertDocumentMetadata(text, headingScope, 'OWNER', 'San');

    expect(insertion).toEqual({
      text: [
        '* TODO Notes',
        '  DEADLINE: <2026-11-08 Sun>',
        '  :PROPERTIES:',
        '  :OWNER: San',
        '  :END:',
        '',
        'body',
      ].join('\n'),
      line: 3,
    });
  });

  it('refuses a malformed key or an unclosed property drawer', () => {
    const text = ['* Notes', '  :PROPERTIES:', '  :ID: one'].join('\n');
    const metadata = readDocumentMetadata(text);
    const documentScope = metadata.scopes[0];
    const headingScope = metadata.scopes[1];
    if (documentScope === undefined || headingScope === undefined) {
      throw new Error('expected both scopes');
    }

    expect(insertDocumentMetadata(text, documentScope, 'BAD KEY', 'x')).toBeNull();
    expect(insertDocumentMetadata(text, headingScope, 'STATUS', 'draft')).toBeNull();
  });
});
