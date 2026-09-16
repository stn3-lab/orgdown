import { describe, expect, it } from 'vitest';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import {
  describeRevisit,
  OPEN_WORK_DAYS,
  QUIET_DAYS,
  revisitCandidates,
} from './revisit';

const TODAY = '2026-09-15';

/** Days before `TODAY`. */
const ago = (days: number): string => {
  const date = new Date(`${TODAY}T00:00:00`);
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
};

/** One document, with everything a rule might look at spelled out. */
const document_ = (
  id: string,
  overrides: Partial<DocumentMaterial> = {},
): DocumentMaterial => ({
  kind: 'journal',
  id,
  key: `journal:${id}`,
  title: id,
  snippet: `${id} 的开头`,
  day: ago(QUIET_DAYS + 1),
  tags: [],
  text: id,
  references: [],
  backlinks: 0,
  openTasks: 0,
  ...overrides,
});

describe('what is worth going back to', () => {
  it('offers what was written once and never used', () => {
    const [candidate] = revisitCandidates([document_('孤独的一条')], TODAY);

    expect(candidate?.reason).toBe('quiet');
    expect(candidate?.ageDays).toBe(QUIET_DAYS + 1);
    expect(describeRevisit(candidate!)).toBe(`${QUIET_DAYS + 1} 天没动过，也没有任何地方指向它`);
  });

  it('leaves a document alone while it is still being used', () => {
    const recent = document_('今天写的', { day: TODAY });

    expect(revisitCandidates([recent], TODAY)).toEqual([]);
    // Young enough to still be on its way, even with open work.
    expect(
      revisitCandidates([document_('上周', { day: ago(3), openTasks: 2 })], TODAY),
    ).toEqual([]);
  });

  it('does not call a tagged or linked document forgotten', () => {
    expect(revisitCandidates([document_('有标签', { tags: ['work'] })], TODAY)).toEqual([]);
    expect(
      revisitCandidates([document_('指着别人', { references: ['note:other'] })], TODAY),
    ).toEqual([]);
  });

  it('offers what something else still points at', () => {
    const [candidate] = revisitCandidates([document_('被引用', { backlinks: 2 })], TODAY);

    expect(candidate?.reason).toBe('still-pointed-at');
    expect(describeRevisit(candidate!)).toContain('还有 2 处引用指着它');
  });

  it('offers unfinished work sooner than silence', () => {
    const [candidate] = revisitCandidates(
      [document_('没做完', { day: ago(OPEN_WORK_DAYS + 1), openTasks: 3 })],
      TODAY,
    );

    expect(candidate?.reason).toBe('open-work');
    expect(describeRevisit(candidate!)).toBe(`${OPEN_WORK_DAYS + 1} 天前写的，里面还有 3 件事没做完`);
  });

  it('says one thing about a document that is all three', () => {
    // Overlapping by construction: the strongest reason is the one shown, so a
    // card never lists three sentences about one document.
    const [candidate] = revisitCandidates([document_('样样都占', { openTasks: 1 })], TODAY);

    expect(candidate?.reason).toBe('open-work');
    expect(revisitCandidates([document_('样样都占', { openTasks: 1 })], TODAY)).toHaveLength(1);
  });

  it('leaves out a document nobody can date', () => {
    // A carrier that cannot say when a file was written has said nothing about
    // whether it is forgotten, and guessing "ancient" would be a tiny lie with
    // a card around it.
    expect(revisitCandidates([document_('没有时间', { day: '' })], TODAY)).toEqual([]);
  });

  it('puts what can be acted on first, and the oldest of its kind before the rest', () => {
    const candidates = revisitCandidates(
      [
        document_('安静', { day: ago(100) }),
        document_('没做完的新的', { day: ago(OPEN_WORK_DAYS + 1), openTasks: 1 }),
        document_('被引用的', { backlinks: 1, day: ago(40) }),
        document_('没做完的旧的', { day: ago(120), openTasks: 1 }),
      ],
      TODAY,
    );

    expect(candidates.map((candidate) => candidate.material.id)).toEqual([
      '没做完的旧的',
      '没做完的新的',
      '被引用的',
      '安静',
    ]);
  });
});
