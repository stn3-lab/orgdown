import { describe, expect, it } from 'vitest';
import {
  anchorOfTitle,
  documentAnchors,
  findHeadingByAnchor,
  headingAnchors,
  resolveAnchor,
} from './anchors.ts';

describe('anchorOfTitle', () => {
  it('slugs a heading the way a note slug is built', () => {
    expect(anchorOfTitle('Reading notes')).toBe('reading-notes');
    expect(anchorOfTitle('  Spaced   out  ')).toBe('spaced-out');
    expect(anchorOfTitle('Q&A (draft)')).toBe('qa-draft');
  });

  it('keeps Chinese titles readable', () => {
    // Transliterating would make a reference unreadable to the person who wrote
    // the heading.
    expect(anchorOfTitle('间隔重复')).toBe('间隔重复');
    expect(anchorOfTitle('间隔 重复')).toBe('间隔-重复');
  });

  it('leaves nothing behind for a title with nothing in it', () => {
    expect(anchorOfTitle('!!!')).toBe('');
    expect(anchorOfTitle('   ')).toBe('');
  });
});

describe('headingAnchors', () => {
  const DOCUMENT = [
    '#+TITLE: Notes',
    '',
    '* Summary',
    '  prose',
    '* TODO Ship it :work:',
    '** Detail',
  ].join('\n');

  it('names every heading, in document order', () => {
    expect(headingAnchors(DOCUMENT)).toEqual([
      { anchor: 'summary', title: 'Summary', level: 1, line: 2, explicit: false },
      { anchor: 'ship-it', title: 'Ship it', level: 1, line: 4, explicit: false },
      { anchor: 'detail', title: 'Detail', level: 2, line: 5, explicit: false },
    ]);
  });

  it('uses the title without its keyword and tags', () => {
    // `* TODO Ship it :work:` is the heading "Ship it"; nobody wants to link to
    // "#todo-ship-it-work".
    expect(headingAnchors(DOCUMENT)[1]?.anchor).toBe('ship-it');
  });

  it('prefers a CUSTOM_ID the user wrote', () => {
    const withId = [
      '* Summary',
      '  :PROPERTIES:',
      '  :CUSTOM_ID: intro',
      '  :END:',
      '',
      '* Summary',
    ].join('\n');

    expect(headingAnchors(withId).map((heading) => heading.anchor)).toEqual(['intro', 'summary']);
    expect(headingAnchors(withId)[0]?.explicit).toBe(true);
  });

  it('numbers a repeated title so both sections can be reached', () => {
    const repeated = ['* Notes', '* Notes', '* Notes'].join('\n');

    expect(headingAnchors(repeated).map((heading) => heading.anchor)).toEqual([
      'notes',
      'notes-2',
      'notes-3',
    ]);
  });

  it('gives an untitled heading an address of its own', () => {
    expect(headingAnchors('*  \nprose')[0]?.anchor).toBe('section-1');
  });
});

describe('findHeadingByAnchor', () => {
  const DOCUMENT = ['* Summary', 'prose', '* Detail', 'more'].join('\n');

  it('finds the section an anchor names', () => {
    expect(findHeadingByAnchor(DOCUMENT, 'detail')).toEqual({
      anchor: 'detail',
      title: 'Detail',
      level: 1,
      line: 2,
      explicit: false,
    });
  });

  it('says so when the section is gone', () => {
    // A reference outlives the heading it pointed at; that is a dangling
    // reference, not a crash.
    expect(findHeadingByAnchor(DOCUMENT, 'deleted')).toBeNull();
  });
});

describe('named blocks as anchors', () => {
  const content = [
    '* 为什么有效',
    '  忘记不是失败。',
    '#+NAME: 间隔的那句话',
    '  每次"想起来"都在加固那条路径。',
    '* 怎么安排',
    '  三个时间尺度就够用了。',
  ].join('\n');

  it('lists headings and named blocks in document order', () => {
    // One namespace, because a reference asks "where in this document"
    // (`ADR-0018`).
    expect(documentAnchors(content).map((anchor) => [anchor.kind, anchor.anchor])).toEqual([
      ['heading', '为什么有效'],
      ['block', '间隔的那句话'],
      ['heading', '怎么安排'],
    ]);
  });

  it('sends a reader to the block, not to the keyword that names it', () => {
    expect(resolveAnchor(content, '间隔的那句话')).toEqual({
      line: 3,
      title: '每次"想起来"都在加固那条路径。',
    });
  });

  it('resolves a heading the document already named', () => {
    expect(resolveAnchor(content, '怎么安排')?.line).toBe(4);
  });

  it('let a written name win over a title that derives the same anchor', () => {
    /*
     * A heading titled `间隔的那句话` would derive that exact anchor, and the
     * person who wrote `#+NAME:` meant the block. Refusing the name would mean
     * the application editing what they wrote.
     */
    const both = ['* 间隔的那句话', '  标题下的正文。', '* 别处', '#+NAME: 间隔的那句话', '  块里的正文。'].join('\n');

    expect(resolveAnchor(both, '间隔的那句话')?.title).toBe('块里的正文。');
  });

  it('ignores case and padding, like every other name', () => {
    expect(resolveAnchor(content, '  间隔的那句话 ')?.line).toBe(3);
  });

  it('reports nothing for a name nobody wrote', () => {
    expect(resolveAnchor(content, '不存在的名字')).toBeNull();
    expect(resolveAnchor(content, '   ')).toBeNull();
  });
});
