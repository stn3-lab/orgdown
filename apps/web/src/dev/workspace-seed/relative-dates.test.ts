import { describe, expect, it } from 'vitest';
import { relativizeDemoDates } from './relative-dates';
import type { WorkspaceDataset } from './dataset';

const DATASET: WorkspaceDataset = {
  name: 'demo',
  files: [
    {
      path: 'journal/2026/2026-09-14.org',
      text: [
        '#+TITLE: 2026-09-14',
        '',
        '* 2026-09-14 Monday',
        '** 09:12 复盘',
        '  :PROPERTIES:',
        '  :ID: demo-2026-09-14-a',
        '  :CREATED: 2026-09-14T01:12:00.000Z',
        '  :UPDATED: 2026-09-14T01:12:00.000Z',
        '  :END:',
        "  写下来，再决定它属于哪里。",
        '  <2026-09-14 Mon 09:00-09:30> 每周复盘',
        '  见 [[orgdown://journal/demo-2026-09-14-a][另一条]]。',
        '',
      ].join('\n'),
    },
    {
      path: 'notes/周回顾.org',
      text: '#+TITLE: 周回顾\n\n* TODO 下一步\n  DEADLINE: <2026-09-21 Mon +1w>\n',
    },
  ],
};

describe('relativizeDemoDates', () => {
  it('moves the newest journal day to today, weekday included', () => {
    const moved = relativizeDemoDates(DATASET, '2026-10-28');
    const journal = moved.files.find((file) => file.path.startsWith('journal/'));

    expect(journal?.path).toBe('journal/2026/2026-10-28.org');
    expect(journal?.text).toContain('#+TITLE: 2026-10-28');
    // 2026-10-28 is a Wednesday.
    expect(journal?.text).toContain('* 2026-10-28 Wednesday');
  });

  it('moves instants and stamps but keeps their clock', () => {
    const moved = relativizeDemoDates(DATASET, '2026-10-28');
    const journal = moved.files.find((file) => file.path.startsWith('journal/'));

    expect(journal?.text).toContain(':CREATED: 2026-10-28T01:12:00.000Z');
    expect(journal?.text).toContain('<2026-10-28 Wed 09:00-09:30> 每周复盘');
    expect(moved.files[1]?.text).toContain('DEADLINE: <2026-11-04 Wed +1w>');
  });

  it('leaves identifiers and links exactly as written', () => {
    const moved = relativizeDemoDates(DATASET, '2026-10-28');
    const journal = moved.files.find((file) => file.path.startsWith('journal/'));

    // An id is not a date: rewriting it would break every reference to it.
    expect(journal?.text).toContain(':ID: demo-2026-09-14-a');
    expect(journal?.text).toContain('[[orgdown://journal/demo-2026-09-14-a][另一条]]');
  });

  it('returns a dataset that has no journal unchanged', () => {
    const notesOnly: WorkspaceDataset = {
      name: 'demo',
      files: [{ path: 'notes/阅读.org', text: '#+TITLE: 阅读\n' }],
    };

    expect(relativizeDemoDates(notesOnly, '2026-10-28')).toBe(notesOnly);
  });

  it('returns a dataset that already ends today unchanged', () => {
    expect(relativizeDemoDates(DATASET, '2026-09-14')).toBe(DATASET);
  });
});
