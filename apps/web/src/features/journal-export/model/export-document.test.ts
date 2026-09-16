import { describe, expect, it } from 'vitest';
import { subtreeAt } from '@orgdown/orgdown-core';
import { DEFAULT_EXPORT_LAYOUT } from '@orgdown/orgdown-export';
import {
  documentToHtmlDocument,
  documentToMarkdown,
  exportDocumentDownload,
  exportDocumentFile,
  noteDocument,
  sectionDocument,
  selectionDocument,
} from './export-document';

const NOTE = {
  title: 'Reading notes',
  body: ['* Summary', '  it works', '** Detail', '  because it does'].join('\n'),
};

describe('noteDocument', () => {
  it('writes the note title as level one and its own headings under it', () => {
    const markdown = documentToMarkdown(noteDocument(NOTE));

    // The note's own `*` is the document's second level, not another title, and
    // it is a heading rather than a bullet.
    expect(markdown).toBe(
      ['# Reading notes', '', '## Summary', '  it works', '### Detail', '  because it does', ''].join(
        '\n',
      ),
    );
  });

  it('keeps a body that has no headings exactly as it was', () => {
    expect(documentToMarkdown(noteDocument({ title: 'Plain', body: 'one thought' }))).toBe(
      '# Plain\n\none thought\n',
    );
  });

  it('drops the trailing blank lines Markdown would leave behind', () => {
    expect(documentToMarkdown(noteDocument({ title: 'Empty', body: '' }))).toBe('# Empty\n');
  });
});

describe('sectionDocument', () => {
  const section = subtreeAt(NOTE.body, 1);
  if (section === null) {
    throw new Error('The fixture must contain a section.');
  }

  it('opens with the section name once, not twice', () => {
    // The headline became the title, so the body starts below it.
    expect(documentToMarkdown(sectionDocument(section))).toBe(
      ['# Summary', '', '  it works', '## Detail', '  because it does', ''].join('\n'),
    );
  });

  it('keeps the section title as the file name', () => {
    expect(exportDocumentDownload(sectionDocument(section), 'markdown').fileName).toBe(
      'summary.md',
    );
  });

  it('names a section that has no title', () => {
    const untitled = subtreeAt('*  \n  body', 0);
    if (untitled === null) {
      throw new Error('The fixture must contain a section.');
    }

    expect(exportDocumentDownload(sectionDocument(untitled), 'markdown').fileName).toBe('节选.md');
  });
});

describe('selectionDocument', () => {
  it('names a selection that starts on a heading, and does not repeat it', () => {
    const document = selectionDocument(
      ['** Detail', 'because it does', '*** Deeper', 'and more'].join('\n'),
      'Reading notes',
    );

    // A selection that begins on a heading is a section of a document, so the
    // heading becomes the title and its children move under it.
    expect(document.title).toBe('Detail');
    expect(documentToMarkdown(document)).toBe(
      // The selection's own depth is the document's: `*** Deeper` is one level
      // under the `** Detail` it was written in.
      ['# Detail', '', 'because it does', '## Deeper', 'and more', ''].join('\n'),
    );
  });

  it('names a fragment after its own first line', () => {
    const document = selectionDocument('一段话，从这里开始\n还有下一行', 'Reading notes');

    expect(document.title).toBe('一段话，从这里开始');
    // The fragment is the document: nothing is dropped from it.
    expect(documentToMarkdown(document)).toBe(
      ['# 一段话，从这里开始', '', '一段话，从这里开始', '还有下一行', ''].join('\n'),
    );
  });

  it('falls back to the note when the selection names nothing', () => {
    // Selecting whitespace is a gesture, not a title.
    expect(selectionDocument('   ', 'Reading notes').title).toBe('Reading notes');
  });

  it('keeps a pasted paragraph out of the file name', () => {
    const long = selectionDocument(`${'很长的第一行'.repeat(20)}`, 'Reading notes');

    expect(long.title.length).toBeLessThanOrEqual(60);
    expect(long.title.endsWith('…')).toBe(true);
  });
});

describe('exportDocumentDownload', () => {
  it('picks the name and type of each format', () => {
    const markdown = exportDocumentDownload(noteDocument({ title: 'Reading Notes!', body: 'x' }), 'markdown');
    const html = exportDocumentDownload(noteDocument({ title: 'Reading Notes!', body: 'x' }), 'html');

    expect(markdown.fileName).toBe('reading-notes.md');
    expect(markdown.mimeType).toBe('text/markdown;charset=utf-8');
    expect(html.fileName).toBe('reading-notes.html');
    expect(html.mimeType).toBe('text/html;charset=utf-8');
  });

  it('renders HTML in the layout the workspace asked for', () => {
    const html = documentToHtmlDocument(noteDocument(NOTE), {
      theme: 'serif',
      page: 'a5',
      orientation: 'landscape',
      margin: 'narrow',
      textSize: 'small',
    });

    expect(html).toContain('@page { size: A5 landscape; margin: 12mm; }');
    expect(html).toContain('Georgia');
    expect(html).toContain('<h1>Reading notes</h1>');
    // A heading leaves with the address the application's own section
    // references use, so `#summary` is the same section here and there
    // (`ADR-0118`).
    expect(html).toContain('<h2 id="summary">Summary</h2>');
    expect(html).toContain('<h3 id="detail">Detail</h3>');
  });

  it('escapes a title that looks like markup', () => {
    // A note called `<b>x</b>` is a note with that name, not bold text.
    expect(documentToHtmlDocument(noteDocument({ title: '<b>x</b>', body: '' }))).toContain(
      '<h1>&lt;b&gt;x&lt;/b&gt;</h1>',
    );
  });
});

describe('exportDocumentFile', () => {
  it('answers with text for the two text formats, name and all', async () => {
    const markdown = await exportDocumentFile(noteDocument(NOTE), 'markdown');

    // The rendering itself is the package's business; this is the file.
    expect(markdown.kind).toBe('text');
    expect(markdown.fileName).toBe('reading-notes.md');
    expect(markdown.mimeType).toBe('text/markdown;charset=utf-8');
    if (markdown.kind === 'text') {
      expect(markdown.text.startsWith('# Reading notes\n')).toBe(true);
    }
  });

  it('answers with a Word package for `docx`', async () => {
    const docx = await exportDocumentFile(noteDocument(NOTE), 'docx');

    expect(docx.kind).toBe('bytes');
    expect(docx.fileName).toBe('reading-notes.docx');
    expect(docx.mimeType).toContain('wordprocessingml.document');
    if (docx.kind === 'bytes') {
      // A zip, because that is what a `.docx` is.
      expect(String.fromCharCode(...docx.bytes.slice(0, 2))).toBe('PK');
    }
  });

  it('asks the caller for a picture rather than inventing one', async () => {
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      (character) => character.charCodeAt(0),
    );
    const asked: string[] = [];

    const docx = await exportDocumentFile(
      noteDocument({ title: '图', body: '[[file:journal/attachments/a.png][图]]\n' }),
      'docx',
      undefined,
      {
        loadAsset: async (path) => {
          asked.push(path);
          return { bytes: png, contentType: 'image/png' };
        },
      },
    );

    expect(asked).toEqual(['journal/attachments/a.png']);
    expect(docx.kind).toBe('bytes');
  });

  it('answers with a book for `epub`, mimetype first', async () => {
    const epub = await exportDocumentFile(noteDocument(NOTE), 'epub');

    expect(epub.kind).toBe('bytes');
    expect(epub.fileName).toBe('reading-notes.epub');
    expect(epub.mimeType).toBe('application/epub+zip');
    if (epub.kind === 'bytes') {
      // The first entry a reader looks at is the uncompressed mimetype.
      expect(new TextDecoder().decode(epub.bytes.slice(38, 58))).toBe('application/epub+zip');
    }
  });
});

describe('a theme a plugin contributed', () => {
  const sepia = {
    id: 'sepia',
    name: '旧纸',
    colors: {
      background: '#f4ecd8',
      text: '#3b3226',
      accent: '#8b5e34',
      muted: '#6f6250',
      rule: '#ddd0b8',
      fill: '#ece2cc',
      code: '#ece2cc',
    },
  };

  it('is the theme the exported page is written in', () => {
    /*
     * The whole point of the declarative ring (`ADR-0160`): the manifest carries
     * data and the export renders it. The theme travels with the call, not with
     * the settings, because it belongs to the plugin.
     */
    const html = exportDocumentDownload(
      noteDocument({ title: '间隔重复', body: '正文\n' }),
      'html',
      { ...DEFAULT_EXPORT_LAYOUT, theme: 'sepia' },
      [sepia],
    ).text;

    expect(html).toContain('--bg: #f4ecd8;');
    expect(html).toContain('--accent: #8b5e34;');
  });

  it('leaves the built-in themes alone', () => {
    const html = exportDocumentDownload(
      noteDocument({ title: '间隔重复', body: '正文\n' }),
      'html',
      DEFAULT_EXPORT_LAYOUT,
      [sepia],
    ).text;

    expect(html).not.toContain('#f4ecd8');
  });
});
