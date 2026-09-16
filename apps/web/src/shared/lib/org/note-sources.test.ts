import { describe, expect, it } from 'vitest';
import { sourcesInBody, sourcesSection, withSources } from './note-sources';

describe('withSources', () => {
  const source = { reference: 'orgdown://note/plan', label: 'Plan' };

  it('puts the sources under the document the application is about to keep', () => {
    expect(withSources('* 复盘\n- 结论', [source])).toBe(
      ['* 复盘', '- 结论', '', '来源：', '- [[orgdown://note/plan][Plan]]'].join('\n'),
    );
  });

  it('adds nothing when there was no material', () => {
    // A dangling 「来源：」 heading promises material nobody can find.
    expect(withSources('* 复盘', [])).toBe('* 复盘');
    expect(withSources('   ', [])).toBe('');
  });

  it('keeps a section the agent wrote instead of writing a second one', () => {
    const written = ['正文', '', '来源：', '- 我自己写的'].join('\n');

    expect(withSources(written, [source])).toBe(written);
  });

  it('writes only the section when there is no body at all', () => {
    expect(withSources('', [source])).toBe('来源：\n- [[orgdown://note/plan][Plan]]');
  });
});

describe('sourcesSection', () => {
  it('writes a heading and one list item per source', () => {
    expect(
      sourcesSection([
        { reference: 'orgdown://journal/abc', label: '09:15 买燕麦奶' },
        { reference: null, label: '一段没有出处的材料' },
      ]),
    ).toBe(
      [
        '来源：',
        '- [[orgdown://journal/abc][09:15 买燕麦奶]]',
        '- 一段没有出处的材料',
      ].join('\n'),
    );
  });
});

describe('sourcesInBody', () => {
  it('reads back what the section wrote', () => {
    const body = [
      '正文在这里。',
      '',
      sourcesSection([
        { reference: 'orgdown://journal/abc', label: '09:15 买燕麦奶' },
        { reference: null, label: '一段没有出处的材料' },
      ]),
    ].join('\n');

    expect(sourcesInBody(body)).toEqual([
      { reference: 'orgdown://journal/abc', label: '09:15 买燕麦奶' },
      { reference: null, label: '一段没有出处的材料' },
    ]);
  });

  it('answers with nothing when the note has no section', () => {
    expect(sourcesInBody('只有正文。')).toEqual([]);
    expect(sourcesInBody('')).toEqual([]);
  });

  it('stops at the end of the list', () => {
    // A `来源：` in the middle of prose is prose: only the list under the
    // heading is a section, and only while it is a list.
    const body = ['来源：', '- [[orgdown://note/a][A]]', '', '后面还有别的段落'].join('\n');

    expect(sourcesInBody(body)).toEqual([{ reference: 'orgdown://note/a', label: 'A' }]);
  });

  it('falls back to the reference when a link has no label', () => {
    expect(sourcesInBody(['来源：', '- [[orgdown://note/a]]'].join('\n'))).toEqual([
      { reference: 'orgdown://note/a', label: 'orgdown://note/a' },
    ]);
  });
});
