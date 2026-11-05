import { describe, expect, it } from 'vitest';
import {
  footnotePattern,
  footnoteReferencesIn,
  parseFootnoteDefinition,
} from './footnotes.ts';

describe('parseFootnoteDefinition', () => {
  it('reads a definition at the start of a line', () => {
    expect(parseFootnoteDefinition('[fn:1] The definition.')).toEqual({
      label: '1',
      text: 'The definition.',
    });
    expect(parseFootnoteDefinition('  [fn:tagged] Indented, as inside a list.')).toEqual({
      label: 'tagged',
      text: 'Indented, as inside a list.',
    });
  });

  it('reads a definition whose text starts on the next line', () => {
    expect(parseFootnoteDefinition('[fn:deferred]')).toEqual({ label: 'deferred', text: '' });
  });

  it('leaves the inline form to the reference matcher', () => {
    // `[fn:: text]` is a reference that carries its own text; it is not a
    // definition written at the start of a line.
    expect(parseFootnoteDefinition('This is inline[fn:: Inline definition].')).toBeNull();
  });

  it('ignores a reference in the middle of a sentence, and a broken bracket', () => {
    expect(parseFootnoteDefinition('A sentence with a reference[fn:1].')).toBeNull();
    expect(parseFootnoteDefinition('[fn:broken No closing bracket.')).toBeNull();
  });
});

describe('footnotePattern', () => {
  it('finds references, inline definitions, and named inline definitions', () => {
    const text = 'one[fn:1] two[fn:: inline] three[fn:named: text]';

    expect([...text.matchAll(footnotePattern())].map((match) => [match[1], match[2]])).toEqual([
      ['1', undefined],
      ['', ' inline'],
      ['named', ' text'],
    ]);
  });

  it('hands back a fresh matcher each time', () => {
    // A shared `/g` expression remembers where it stopped, and would skip the
    // matches of the next document it was used on.
    const text = 'a[fn:1] b[fn:2]';

    expect([...text.matchAll(footnotePattern())]).toHaveLength(2);
    expect([...text.matchAll(footnotePattern())]).toHaveLength(2);
  });
});

describe('footnoteReferencesIn', () => {
  it('reports citations in document order with their definitions', () => {
    const text = [
      '#+TITLE: Notes',
      'A claim[fn:source] and another[fn:2].',
      '',
      '[fn:source] The source, with its explanation.',
      '[fn:2] Second definition.',
    ].join('\n');

    expect(footnoteReferencesIn(text)).toEqual([
      {
        label: 'source',
        text: 'The source, with its explanation.',
        inline: false,
        hasDefinition: true,
        index: text.indexOf('[fn:source]'),
        line: 1,
      },
      {
        label: '2',
        text: 'Second definition.',
        inline: false,
        hasDefinition: true,
        index: text.indexOf('[fn:2].'),
        line: 1,
      },
    ]);
  });

  it('does not report the definition line as a second citation', () => {
    const text = 'A claim[fn:a].\n[fn:a] The definition.';

    expect(footnoteReferencesIn(text)).toHaveLength(1);
    expect(footnoteReferencesIn(text)[0]).toMatchObject({ line: 0, label: 'a' });
  });

  it('reads indented continuation lines as part of a definition', () => {
    const text = [
      'A claim[fn:long].',
      '[fn:long] First line.',
      '  Second line.',
      '  Third line.',
    ].join('\n');

    expect(footnoteReferencesIn(text)[0]?.text).toBe(
      'First line. Second line. Third line.',
    );
  });

  it('keeps inline definitions at the place they are cited', () => {
    const text = 'Before[fn:: Written inline] after.';

    expect(footnoteReferencesIn(text)).toEqual([
      {
        label: '',
        text: 'Written inline',
        inline: true,
        hasDefinition: true,
        index: text.indexOf('[fn::'),
        line: 0,
      },
    ]);
  });

  it('reports a named citation whose definition is missing', () => {
    expect(footnoteReferencesIn('A claim[fn:gone].')[0]).toMatchObject({
      label: 'gone',
      text: '',
      hasDefinition: false,
    });
  });

  it('returns a fresh result for the same document each time', () => {
    const text = 'A[fn:1].\n[fn:1] Definition.';

    expect(footnoteReferencesIn(text)).toHaveLength(1);
    expect(footnoteReferencesIn(text)).toHaveLength(1);
  });
});
