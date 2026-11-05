import { describe, expect, it } from 'vitest';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';
import {
  MATERIAL_CARD_WITH_QUOTE_HEIGHT,
  MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT,
  materialCardHeight,
  materialGroupHeight,
  materialMeta,
  materialQuote,
} from './material-card';

const material = (overrides: Partial<BacklinkSource> = {}): BacklinkSource => ({
  kind: 'note',
  id: 'reference',
  label: 'Reference',
  day: '',
  line: 0,
  context: '',
  ...overrides,
});

describe('materialMeta', () => {
  it('does not repeat a note card tag', () => {
    expect(materialMeta(material())).toBe('');
  });

  it('prints a journal day without repeating the journal tag', () => {
    expect(materialMeta(material({ kind: 'journal', day: '2026-11-01' }))).toBe(
      '2026年11月1日 周日',
    );
  });

  it('prints nothing when a journal has no date', () => {
    expect(materialMeta(material({ kind: 'journal', day: '' }))).toBe('');
  });
});

describe('material measurement', () => {
  it('uses a shorter card when its context repeats its label', () => {
    const item = material({ label: 'Same', context: 'Same' });

    expect(materialQuote(item)).toBe('');
    expect(materialCardHeight(item)).toBe(MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT);
  });

  it('includes the group chrome and the gaps between cards', () => {
    const quoted = material({ label: 'Label', context: 'A sentence around the link.' });
    const unquoted = material({ id: 'plain', label: 'Same', context: 'Same' });

    expect(
      materialGroupHeight([quoted, quoted, unquoted]),
    ).toBe(2 + 16 + 24 + MATERIAL_CARD_WITH_QUOTE_HEIGHT * 2 + MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT + 12);
  });

  it('measures the rail group by its cards alone', () => {
    const quoted = material({ label: 'Label', context: 'A sentence around the link.' });
    const unquoted = material({ id: 'plain', label: 'Same', context: 'Same' });

    expect(materialGroupHeight([quoted, unquoted], false)).toBe(
      MATERIAL_CARD_WITH_QUOTE_HEIGHT + MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT + 6,
    );
  });
});
