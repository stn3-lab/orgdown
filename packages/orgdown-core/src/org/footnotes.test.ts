import { describe, expect, it } from 'vitest';
import { footnotePattern, parseFootnoteDefinition } from './footnotes.ts';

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
