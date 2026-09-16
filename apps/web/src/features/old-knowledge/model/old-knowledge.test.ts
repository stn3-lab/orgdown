import { describe, expect, it } from 'vitest';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import { MAX_OLD_KNOWLEDGE, OLD_DAYS, oldKnowledgeFor } from './old-knowledge';

const TODAY = '2026-09-15';

/** Days before `TODAY`, as a local day. */
const ago = (days: number): string => {
  const date = new Date(`${TODAY}T00:00:00`);
  date.setDate(date.getDate() - days);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** One document. */
const document_ = (
  id: string,
  overrides: Partial<DocumentMaterial> = {},
): DocumentMaterial => ({
  kind: 'note',
  id,
  key: `note:${id}`,
  title: id,
  snippet: `${id} 的开头`,
  day: ago(OLD_DAYS + 10),
  text: id,
  tags: [],
  references: [],
  backlinks: 0,
  openTasks: 0,
  ...overrides,
});

describe('old knowledge worth another look', () => {
  it('offers what an old document shares with the new one', () => {
    const target = document_('新项目', { day: TODAY, tags: ['工作'] });
    const old = document_('上一个项目踩过的坑', { tags: ['工作'] });

    const [found] = oldKnowledgeFor(target, [target, old], TODAY);

    expect(found?.document.key).toBe('note:上一个项目踩过的坑');
    expect(found?.reason).toContain('共同标签 #工作');
    // The program says how long ago it was, because that is what it can see —
    // never "you have not looked at this since".
    expect(found?.ageDays).toBe(OLD_DAYS + 10);
  });

  it('reaches a document through a reference both of them carry', () => {
    const target = document_('新项目', {
      day: TODAY,
      references: ['note:共同的方法'],
    });
    const old = document_('旧项目', { references: ['note:共同的方法'] });

    expect(oldKnowledgeFor(target, [target, old], TODAY)).toHaveLength(1);
  });

  it('leaves out what is not old enough, and what has nothing in common', () => {
    const target = document_('新项目', { day: TODAY, tags: ['工作'] });
    const recent = document_('上个月的项目', { day: ago(OLD_DAYS - 1), tags: ['工作'] });
    const unrelated = document_('一本读过的书', { tags: ['读书'] });

    expect(oldKnowledgeFor(target, [target, recent, unrelated], TODAY)).toEqual([]);
  });

  it('does not remind somebody of what the note already links to', () => {
    /*
     * The rule `ADR-0068` uses for a discovery, in both directions: a document
     * the note already points at, or that points at the note, is in front of the
     * reader already.
     */
    const target = document_('新项目', {
      day: TODAY,
      tags: ['工作'],
      references: ['note:已经引用的旧项目'],
    });
    const alreadyCited = document_('已经引用的旧项目', { tags: ['工作'] });
    const pointsHere = document_('指向这里的老笔记', {
      tags: ['工作'],
      references: ['note:新项目'],
    });

    expect(oldKnowledgeFor(target, [target, alreadyCited], TODAY)).toEqual([]);
    expect(oldKnowledgeFor(target, [target, pointsHere], TODAY)).toEqual([]);
  });

  it('leaves out a document nobody can date, and never offers the note itself', () => {
    const target = document_('新项目', { day: TODAY, tags: ['工作'] });

    expect(oldKnowledgeFor(target, [target], TODAY)).toEqual([]);
    expect(
      oldKnowledgeFor(target, [target, document_('没有日期', { day: '', tags: ['工作'] })], TODAY),
    ).toEqual([]);
  });

  it('keeps the graph’s order, and stops at the cap', () => {
    const target = document_('新项目', {
      day: TODAY,
      tags: ['工作', '读书'],
      references: ['note:共同的方法'],
    });
    const many = Array.from({ length: MAX_OLD_KNOWLEDGE + 4 }, (_, index) =>
      document_(`旧 ${index}`, { tags: ['工作'], references: ['note:共同的方法'] }),
    );
    const muchOlder = document_('更久以前', { tags: ['工作', '读书'], references: ['note:共同的方法'] });

    const found = oldKnowledgeFor(target, [target, ...many, muchOlder], TODAY);

    expect(found).toHaveLength(MAX_OLD_KNOWLEDGE);
    // Two shared tags and a shared reference beat one of each.
    expect(found[0]?.document.key).toBe('note:更久以前');
  });
});
