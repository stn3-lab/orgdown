import { describe, expect, it } from 'vitest';
import type { FootnoteReference } from '@orgdown/orgdown-core';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import {
  footnoteMaterialsOf,
  isFootnoteMaterial,
  noteMaterials,
} from './note-material';

const footnote = (overrides: Partial<FootnoteReference> = {}): FootnoteReference => ({
  label: 'source',
  text: 'The definition.',
  inline: false,
  hasDefinition: true,
  index: 10,
  line: 2,
  ...overrides,
});

const link = (line: number): BacklinkSource => ({
  kind: 'note',
  id: 'other',
  label: 'Other',
  day: '',
  line,
  context: '',
});

describe('note materials', () => {
  it('turns a citation into a footnote card material', () => {
    const [material] = footnoteMaterialsOf([footnote()]);

    expect(material).toMatchObject({
      kind: 'footnote',
      label: '脚注 source',
      line: 2,
      context: 'The definition.',
      hasDefinition: true,
    });
    expect(material === undefined ? false : isFootnoteMaterial(material)).toBe(true);
  });

  it('names an anonymous inline footnote without inventing a marker', () => {
    expect(
      footnoteMaterialsOf([
        footnote({ label: '', inline: true, text: 'Written inline' }),
      ])[0],
    ).toMatchObject({ label: '脚注', marker: '', context: 'Written inline' });
  });

  it('merges links and footnotes in document order', () => {
    const materials = noteMaterials(
      [link(8), link(1)],
      footnoteMaterialsOf([footnote({ line: 3 }), footnote({ index: 20, line: 5 })]),
    );

    expect(materials.map(({ line }) => line)).toEqual([1, 3, 5, 8]);
  });
});
