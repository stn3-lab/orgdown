import { describe, expect, it } from 'vitest';
import {
  documentId,
  lineOfOffset,
  lineTextOf,
  extractReferences,
  extractReferencesInText,
  journalReference,
  namedBlockNames,
  noteNameOfTarget,
  noteReference,
  parseDocumentId,
  parseReference,
  referenceOccurrences,
  resolveNoteSlug,
  referencesInText,
} from './links.ts';

/*
 * A typed URL is a link (`ADR-0211`), and it is **not** a workspace reference:
 * the graph is about documents of one's own, and a page on the web is not one —
 * a `link:` query that counted every pasted address would be unusable.
 */
describe('a URL somebody typed as itself', () => {
  it('is never a reference the graph has to resolve', () => {
    expect(extractReferences('see https://example.com/a and orgdown://note/x')).toEqual([
      'orgdown://note/x',
    ]);
  });
});

describe('journalReference', () => {
  it('builds the canonical reference', () => {
    expect(journalReference('abc-123')).toBe('orgdown://journal/abc-123');
  });
});

describe('extractReferences', () => {
  it('finds a bare reference, which is what copying produces', () => {
    expect(extractReferences('see orgdown://journal/abc for context')).toEqual([
      'orgdown://journal/abc',
    ]);
  });

  it('finds a reference wrapped in Org link syntax', () => {
    expect(extractReferences('[[orgdown://journal/abc][earlier note]]')).toEqual([
      'orgdown://journal/abc',
    ]);
  });

  it('does not swallow sentence punctuation', () => {
    expect(extractReferences('as noted in orgdown://journal/abc.')).toEqual([
      'orgdown://journal/abc',
    ]);
  });

  it('collapses duplicates and keeps first-seen order', () => {
    expect(extractReferences('orgdown://journal/b then orgdown://journal/a then b again')).toEqual([
      'orgdown://journal/b',
      'orgdown://journal/a',
    ]);
  });

  it('ignores ordinary URLs and prose', () => {
    expect(extractReferences('https://example.com/a and /relative/path')).toEqual([]);
  });

  it('returns nothing for text without references', () => {
    expect(extractReferences('今天读了关于间隔重复的一篇文章。')).toEqual([]);
  });
});

describe('parseReference', () => {
  it('parses a journal reference', () => {
    expect(parseReference('orgdown://journal/abc-123')).toEqual({
      kind: 'journal',
      id: 'abc-123',
      anchor: null,
    });
  });

  it('parses a note reference', () => {
    expect(parseReference(noteReference('reading-notes'))).toEqual({
      kind: 'note',
      id: 'reading-notes',
      anchor: null,
    });
  });

  it('reads the section a reference names (`F-OE-009`)', () => {
    expect(parseReference(noteReference('reading-notes', 'interval-repetition'))).toEqual({
      kind: 'note',
      id: 'reading-notes',
      anchor: 'interval-repetition',
    });
    expect(noteReference('reading-notes', '间隔重复')).toBe(
      'orgdown://note/reading-notes#间隔重复',
    );
  });

  it('ignores an anchor on an entry', () => {
    // An entry is a paragraph: it has no sections to point into.
    expect(parseReference('orgdown://journal/abc-123#anything')?.anchor).toBeNull();
  });

  it('keeps the anchor when a reference is extracted from text', () => {
    expect(extractReferences('as in [[orgdown://note/reading#detail][that bit]]')).toEqual([
      'orgdown://note/reading#detail',
    ]);
  });

  it('reads a reference to a note whose title is not in Latin letters', () => {
    /*
     * A note titled in Chinese gets a Chinese slug — `noteSlug` keeps letters as
     * it finds them — so a reference to it is one the application writes itself.
     * A pattern that only accepted ASCII would silently drop the link, and the
     * graph would lose an edge nobody could explain.
     */
    expect(extractReferences('见 [[orgdown://note/间隔重复][间隔重复]]')).toEqual([
      'orgdown://note/间隔重复',
    ]);
    expect(parseReference('orgdown://note/间隔重复#锚点')).toEqual({
      kind: 'note',
      id: '间隔重复',
      anchor: '锚点',
    });
  });

  it('stops at punctuation, which Chinese prose does not put spaces around', () => {
    // `。` is not part of the id, or every reference in a Chinese sentence would
    // swallow the end of the sentence.
    expect(extractReferences('见 orgdown://note/间隔重复。就这样')).toEqual([
      'orgdown://note/间隔重复',
    ]);
  });

  it('rejects a foreign scheme or an unknown family', () => {
    expect(parseReference('https://example.com/a')).toBeNull();
    expect(parseReference('orgdown://block/abc')).toBeNull();
  });

  it('rejects a reference with no target', () => {
    expect(parseReference('orgdown://journal/')).toBeNull();
  });
});

describe('document identity', () => {
  it('namespaces an entry and a note that share an id', () => {
    // The whole reason for the prefix: these are two different documents.
    expect(documentId('journal', 'abc')).toBe('journal:abc');
    expect(documentId('note', 'abc')).toBe('note:abc');
  });

  it('round-trips through parseDocumentId', () => {
    expect(parseDocumentId(documentId('note', 'reading-notes'))).toEqual({
      kind: 'note',
      id: 'reading-notes',
      // A graph identity names a document; a section is not one (`ADR-0015`).
      anchor: null,
    });
  });

  it('rejects values that are not document identities', () => {
    expect(parseDocumentId('journal')).toBeNull();
    expect(parseDocumentId(':abc')).toBeNull();
    expect(parseDocumentId('journal:')).toBeNull();
    expect(parseDocumentId('block:abc')).toBeNull();
  });
});

describe('references with their positions', () => {
  const TEXT = ['nothing here', 'see orgdown://note/reading, and more', 'orgdown://note/reading again'].join('\n');

  it('finds every reference, with where it is', () => {
    const occurrences = referenceOccurrences(TEXT);

    /*
     * Duplicates are kept: a document that mentions the same target twice has
     * mentioned it in two places, and a backlink row wants the first of them
     * (`ADR-0061`).
     */
    expect(occurrences.map((found) => found.reference)).toEqual([
      'orgdown://note/reading',
      'orgdown://note/reading',
    ]);
    // The trailing comma ends a sentence, not a reference.
    expect(occurrences[0]?.index).toBe(TEXT.indexOf('orgdown://note/reading,'));
    expect(occurrences[1]?.index).toBe(TEXT.lastIndexOf('orgdown://note/reading'));
  });

  it('turns an offset into a line, and a line back into its text', () => {
    const at = TEXT.indexOf('orgdown://note/reading again');
    const line = lineOfOffset(TEXT, at);

    expect(line).toBe(2);
    expect(lineTextOf(TEXT, line)).toBe('orgdown://note/reading again');
    // The same convention the editor and the outline use (`ADR-0060`).
    expect(lineOfOffset(TEXT, 0)).toBe(0);
    expect(lineTextOf(TEXT, 99)).toBe('');
  });
});

describe('noteNameOfTarget', () => {
  it('reads a document’s own name out of a link', () => {
    /*
     * `ADR-0151`: the target people write for a document of their own is its
     * name. Everything downstream turns that name into a slug (`noteSlug`) and
     * asks the workspace whether it exists.
     */
    expect(noteNameOfTarget('间隔重复')).toBe('间隔重复');
    expect(noteNameOfTarget('  Reading notes  ')).toBe('Reading notes');
    // A colon later in the title is still a title.
    expect(noteNameOfTarget('笔记: 草稿')).toBe('笔记: 草稿');
  });

  it('leaves every other kind of address to its own reader', () => {
    // Schemes — including our own — are somebody else's syntax.
    expect(noteNameOfTarget('https://example.com')).toBeNull();
    expect(noteNameOfTarget('file:journal/attachments/a.png')).toBeNull();
    expect(noteNameOfTarget('mailto:sam@example.com')).toBeNull();
    expect(noteNameOfTarget('orgdown://note/reading')).toBeNull();
    // Org's internal forms: a headline search and a custom id.
    expect(noteNameOfTarget('*什么时候再看一次')).toBeNull();
    expect(noteNameOfTarget('#custom-id')).toBeNull();
    // A path is a path.
    expect(noteNameOfTarget('attachments/diagram.png')).toBeNull();
    expect(noteNameOfTarget('   ')).toBeNull();
  });
});

describe('referencesInText', () => {
  it('reads both forms, in the order they were written', () => {
    /*
     * `ADR-0151`: a vault written in Emacs is full of `[[名字]]`, and "what does
     * this text point at" has to answer for both forms or half of somebody's
     * links are invisible to the graph.
     */
    const text = [
      '见 [[间隔重复]] 与 [[orgdown://note/周回顾][周回顾]]，',
      '还有 [[Reading notes][那篇英文的]]。',
    ].join('\n');

    expect(referencesInText(text)).toEqual([
      { reference: 'orgdown://note/间隔重复', index: 2 },
      { reference: 'orgdown://note/周回顾', index: 15 },
      { reference: 'orgdown://note/reading-notes', index: 45 },
    ]);
  });

  it('leaves the targets that belong to somebody else', () => {
    // Schemes, Org's internal forms and paths are other syntaxes (`ADR-0151`).
    const text = '[[https://example.com][站点]] [[file:a.png]] [[*标题]] [[#id]] [[a/b]]';

    expect(referencesInText(text)).toEqual([]);
  });

  it('does not read one link twice', () => {
    // Our own form has a scheme, so the name scan refuses it: one occurrence.
    expect(referencesInText('[[orgdown://note/reading][读]]')).toEqual([
      { reference: 'orgdown://note/reading', index: 2 },
    ]);
  });

  it('leaves a name to the block that took it', () => {
    /*
     * `ADR-0018`: `[[foo]]` next to `#+NAME: foo` points at that block, and the
     * graph must not also claim the document points at a note called foo — the
     * same precedence the reading surface and the exporter use.
     */
    const text = ['#+NAME: 间隔重复', '| 表 |', '', '见 [[间隔重复]] 和 [[周回顾]]。'].join('\n');

    expect(referencesInText(text)).toEqual([
      { reference: 'orgdown://note/周回顾', index: 33 },
    ]);
  });

  it('finds the note whose title is the name', () => {
    /*
     * `F-OE-009` AC-OE-009.1: `[[Reading notes]]` points at the document called
     * that, even when its file is named something else — the vault is somebody
     * else's, and the title is what they linked by (`ADR-0153`).
     */
    const notes = [
      { slug: 'notes-about-reading', title: 'Reading notes' },
      { slug: '周回顾', title: '周回顾' },
    ];

    expect(referencesInText('见 [[Reading notes]] 与 [[周回顾]]。', notes)).toEqual([
      { reference: 'orgdown://note/notes-about-reading', index: 2 },
      { reference: 'orgdown://note/周回顾', index: 22 },
    ]);
  });
});

describe('resolveNoteSlug', () => {
  const notes = [
    { slug: 'reading-notes', title: '读书笔记' },
    { slug: 'notes-about-reading', title: 'Reading notes' },
    { slug: '间隔重复', title: '间隔重复' },
  ];

  it('addresses the file the name would get', () => {
    // `[[Reading notes]]` and `reading-notes.org` are one thing, and the address
    // is what the application itself would have written (`ADR-0009`'s spelling).
    expect(resolveNoteSlug(notes, 'Reading notes')).toBe('reading-notes');
    expect(resolveNoteSlug(notes, 'reading-notes')).toBe('reading-notes');
  });

  it('finds a note by title when no file has that name', () => {
    // The case a vault written elsewhere is full of: a title that is not a file
    // name (`AC-OE-009.1`).
    expect(resolveNoteSlug(notes, '读书笔记')).toBe('reading-notes');
    expect(resolveNoteSlug(notes, '  读书笔记  ')).toBe('reading-notes');
  });

  it('does not care about case, because a hand-typed link varies', () => {
    expect(resolveNoteSlug(notes, 'reading NOTES')).toBe('reading-notes');
  });

  it('folds what was typed, the way every other lookup does', () => {
    /*
     * `ADR-0171`/`ADR-0179`: an input method inserts a space, and a full-width
     * colon is a different character from its half-width twin. The switcher and
     * the `[[` selector have folded what is typed since `ADR-0179`; a name
     * already written into the text has to be the same lookup — otherwise a link
     * the selector offered would stop working the moment it was written down.
     */
    expect(resolveNoteSlug(notes, '间隔 重复')).toBe('间隔重复');
    expect(resolveNoteSlug([{ slug: 'weekly', title: '周报：九月' }], '周报: 九月')).toBe('weekly');
  });

  it('keeps the address when a name is nobody’s', () => {
    // A dangling link still goes somewhere: the note page says it is not there
    // (`ADR-0061`), and creating it later is one click.
    expect(resolveNoteSlug(notes, '还没有写的一篇')).toBe('还没有写的一篇');
    expect(resolveNoteSlug(notes, 'Two  spaces')).toBe('two-spaces');
  });

  it('refuses to pick between two notes that claim the same title', () => {
    /*
     * Two notes called the same thing is a fact about somebody's folder, and
     * choosing one of them would be inventing a decision the link did not make.
     */
    const twins = [
      { slug: 'a', title: '会议记录' },
      { slug: 'b', title: '会议记录' },
    ];

    expect(resolveNoteSlug(twins, '会议记录')).toBe('会议记录');
  });

  it('answers with the file’s own spelling of the slug', () => {
    // A file somebody named `README.org` keeps its capitals in the address.
    expect(resolveNoteSlug([{ slug: 'README', title: 'readme' }], 'readme')).toBe('README');
  });

  it('finds a note by one of its other names', () => {
    /*
     * `F-OE-009` US4 / `AC-OE-009.5`: a document may answer to more than its
     * title, so `[[SR]]` can point at 间隔重复 without anybody renaming a file.
     */
    const withAliases = [
      { slug: '间隔重复', title: '间隔重复', aliases: ['SR', 'spaced repetition'] },
    ];

    expect(resolveNoteSlug(withAliases, 'SR')).toBe('间隔重复');
    expect(resolveNoteSlug(withAliases, 'sr')).toBe('间隔重复');
    expect(resolveNoteSlug(withAliases, '  spaced   repetition  ')).toBe('间隔重复');
    // A name nobody claims is still just a name.
    expect(resolveNoteSlug(withAliases, '别的名字')).toBe('别的名字');
  });

  it('treats titles and aliases as one pool when they collide', () => {
    /*
     * One note calls itself 会议记录; another says it also answers to that. The
     * question is the same as two identical titles, and the answer has to be the
     * same too — preferring the title would be inventing a decision the text did
     * not make (`ADR-0153`).
     */
    const colliding = [
      { slug: 'a', title: '会议记录' },
      { slug: 'b', title: '周会', aliases: ['会议记录'] },
    ];

    expect(resolveNoteSlug(colliding, '会议记录')).toBe('会议记录');
  });
});

describe('extractReferencesInText', () => {
  it('answers with the targets, both forms, each named once', () => {
    /*
     * The string half, for the callers that build an index of "what does this
     * document point at" (`ADR-0151`): an entry that mentions the same note
     * twice is still one backlink, exactly as in `extractReferences`.
     */
    const text = '见 [[间隔重复]]、[[间隔重复]] 和 [[orgdown://note/周回顾][周回顾]]。';

    expect(extractReferencesInText(text)).toEqual([
      'orgdown://note/间隔重复',
      'orgdown://note/周回顾',
    ]);
  });

  it('asks the same question as the occurrence scan', () => {
    // Two functions over one scan: a name a block claimed is nobody's target.
    const text = ['#+NAME: foo', '| 表 |', '', '见 [[foo]]。'].join('\n');

    expect(extractReferencesInText(text)).toEqual([]);
  });
});

describe('namedBlockNames', () => {
  it('reads the names the way a link is compared with them', () => {
    // `#+NAME: Reading` and `[[reading]]` name the same block (`ADR-0018`).
    const text = ['#+NAME: Reading', '| a |', '', '#+NAME:  间隔重复  ', '| b |'].join('\n');

    expect([...namedBlockNames(text)].sort()).toEqual(['reading', '间隔重复']);
  });
});
