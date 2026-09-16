import { describe, expect, it } from 'vitest';
import { documentSections, materialSectionOf, sectionAtLine } from './cluster-sections';

/** A deliverable with nesting, a repeated title and an authored anchor. */
const body = [
  '#+TITLE: 调研',
  '',
  '* 结论',
  '  见 [[orgdown://note/资料][资料]]。',
  '',
  '* 相关工作',
  '  一段话。',
  '** 既有方案',
  '  :PROPERTIES:',
  '  :CUSTOM_ID: prior-art',
  '  :END:',
  '  别人怎么做的。',
  '',
  '* 结论',
  '  又一次。',
].join('\n');

describe('documentSections', () => {
  it('names sections the way a reference does', () => {
    /*
     * A section is called what `headingAnchors` calls it, which is what a link,
     * a `?section=…` address and the outline all use (`ADR-0015`). A second
     * heading with a title already used is numbered rather than unreachable, and
     * a `CUSTOM_ID` the user wrote wins.
     */
    expect(documentSections(body).map((section) => [section.level, section.anchor, section.title])).toEqual([
      [1, '结论', '结论'],
      [1, '相关工作', '相关工作'],
      [2, 'prior-art', '既有方案'],
      [1, '结论-2', '结论'],
    ]);
  });

  it('knows where a block added to a section goes', () => {
    const sections = documentSections(body);

    // The end of the section's subtree: after its own text and its subsections,
    // which is where Org's own capture puts a block aimed at a headline.
    expect(sections.map((section) => section.line)).toEqual([2, 5, 7, 13]);
    expect(sections[1]?.insertAt).toBe(13);
    // The last section ends where the document does.
    expect(sections[3]?.insertAt).toBe(15);
  });

  it('has nothing to say about a document with no headings', () => {
    expect(documentSections('只有一段话。\n')).toEqual([]);
    expect(documentSections('')).toEqual([]);
  });
});

describe('sectionAtLine', () => {
  const sections = documentSections(body);

  it('picks the innermost heading above the line', () => {
    // The sentence that cites the material is *in* 既有方案, and saying it is in
    // 相关工作 would be true and useless.
    expect(sectionAtLine(sections, 3)?.title).toBe('结论');
    expect(sectionAtLine(sections, 12)?.title).toBe('既有方案');
    // Two headings with one title are told apart by the anchor, not the title.
    expect(sectionAtLine(sections, 14)?.anchor).toBe('结论-2');
  });

  it('answers nothing for a line that is not in a section', () => {
    /*
     * A preamble line is above every heading, and a line the note no longer has
     * (the index remembers one, `ADR-0061`) is not guessed at: the card then
     * says nothing rather than pointing at the wrong place.
     */
    expect(sectionAtLine(sections, 0)).toBeNull();
    expect(sectionAtLine(sections, null)).toBeNull();
    expect(sectionAtLine(sections, -1)).toBeNull();
    expect(sectionAtLine([], 3)).toBeNull();
  });
});

describe('materialSectionOf', () => {
  it('hands a card a name and a way in, and nothing else', () => {
    // The depth and the insertion point are the page's business; a card that
    // carried them would know where the document could be written to.
    const section = documentSections(body)[1] ?? null;

    expect(materialSectionOf(section)).toEqual({ anchor: '相关工作', title: '相关工作' });
    expect(materialSectionOf(null)).toBeNull();
  });
});
