import { describe, expect, it } from 'vitest';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import { emergingThemes, excerptAround, MIN_DOCUMENTS, WINDOW_DAYS } from './emerging';

const TODAY = '2026-09-15';

/** Days before `TODAY`, as a local day. */
const ago = (days: number): string => {
  const date = new Date(`${TODAY}T00:00:00`);
  date.setDate(date.getDate() - days);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** One recent entry. */
const entry = (id: string, day: string, text: string): DocumentMaterial => ({
  kind: 'journal',
  id,
  key: `journal:${id}`,
  title: text.split('\n')[0] ?? '',
  snippet: text,
  day,
  tags: [],
  text,
  references: [],
  backlinks: 0,
  openTasks: 0,
});

describe('the themes emerging in a month of writing', () => {
  it('finds a word that keeps coming back, and the documents that carry it', () => {
    const themes = emergingThemes(
      [
        entry('a', ago(2), '在读一本讲间隔重复的书'),
        entry('b', ago(5), '间隔重复比临时抱佛脚省力'),
        entry('c', ago(9), '把间隔重复写进了周复盘'),
      ],
      [],
      TODAY,
    );

    const found = themes.find((theme) => theme.term === '重复');
    expect(found?.documents.map((document) => document.id)).toEqual(['a', 'b', 'c']);
    expect(found?.latest).toBe(ago(2));
  });

  it('leaves out a word that is already a name', () => {
    // The one thing this feature is looking for is a theme nobody has named, so
    // a word the workspace already uses as a tag is not a finding.
    const documents = [
      entry('a', ago(2), '间隔重复很省时间 #间隔重复'),
      entry('b', ago(3), '又想到间隔重复'),
      entry('c', ago(4), '间隔重复的第三种用法'),
    ];

    expect(emergingThemes(documents, [], TODAY).map((theme) => theme.term)).toContain('重复');
    expect(emergingThemes(documents, ['间隔重复'], TODAY).map((theme) => theme.term)).not.toContain(
      '间隔重复',
    );
    // The pieces of a named tag are still words in the writing; only the name
    // itself is taken.
    expect(emergingThemes(documents, ['间隔重复'], TODAY).map((theme) => theme.term)).toContain(
      '重复',
    );
  });

  it('wants several documents, not one document that repeats itself', () => {
    // A word written ten times in one entry is one person's afternoon.
    const oneLong = entry('a', ago(1), '复盘 复盘 复盘 复盘 复盘 复盘 复盘 复盘');
    expect(emergingThemes([oneLong], [], TODAY)).toEqual([]);

    const enough = Array.from({ length: MIN_DOCUMENTS }, (_, index) =>
      entry(`e${index}`, ago(index + 1), '复盘这件事'),
    );
    expect(emergingThemes(enough, [], TODAY).map((theme) => theme.term)).toContain('复盘');
  });

  it('only looks at the last month', () => {
    const old = Array.from({ length: 4 }, (_, index) =>
      entry(`old-${index}`, ago(WINDOW_DAYS + index + 1), '更早以前的主题'),
    );

    expect(emergingThemes(old, [], TODAY).map((theme) => theme.term)).not.toContain('主题');
  });

  it('leaves out the documents it cannot place in time', () => {
    // A carrier that cannot say when a file was written has said nothing about
    // whether it was written lately (`ADR-0020`), so it is not evidence.
    const undated = Array.from({ length: 4 }, (_, index) =>
      entry(`u${index}`, '', '没有日期的主题'),
    );

    expect(emergingThemes(undated, [], TODAY)).toEqual([]);
  });

  it('puts the themes carried by the most documents first', () => {
    const themes = emergingThemes(
      [
        entry('a', ago(1), '间隔重复'),
        entry('b', ago(2), '间隔重复和复盘'),
        entry('c', ago(3), '间隔重复和复盘'),
        entry('d', ago(4), '复盘'),
      ],
      [],
      TODAY,
    );

    // 「重复」 is in three documents, 「复盘」 in three as well, and the tie goes to
    // the one seen most recently.
    expect(themes[0]?.term).toBe('重复');
    expect(themes[0]?.documents).toHaveLength(3);
  });
});

describe('excerptAround', () => {
  it('shows the writing around the word, not the document opening', () => {
    const text = `${'开'.repeat(80)}中间说到间隔重复${'尾'.repeat(80)}`;
    const excerpt = excerptAround('间隔重复', text, 10);

    // Evidence that does not contain what it is evidence for would ask the
    // reader to take the count on faith.
    expect(excerpt).toContain('间隔重复');
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);
  });

  it('takes the markup off, and falls back to the opening', () => {
    // A word can be counted from prose the excerpt cannot find in one piece —
    // and then the opening is what there is.
    expect(excerptAround('间隔重复', '见 [[orgdown://note/x][间隔重复]] 那一篇', 40)).toBe(
      '见 间隔重复 那一篇',
    );
    expect(excerptAround('找不到', '一段普通的话', 40)).toBe('一段普通的话');
  });
});
