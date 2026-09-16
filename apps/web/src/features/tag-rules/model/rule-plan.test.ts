import { describe, expect, it } from 'vitest';
import type { RuleMatch } from '@/entities/journal-entry/api/journal-repository';
import { planRuleApplication } from './rule-plan';

/** One matched document, with the fields a plan reads. */
const match = (overrides: Partial<RuleMatch> & { readonly id: string }): RuleMatch => ({
  kind: 'journal',
  title: `条目 ${overrides.id}`,
  path: 'journal/2026/2026-09-14.org',
  day: '2026-09-14',
  tags: [],
  ...overrides,
});

const rule = { name: '会议跟进', add: ['会议', '待跟进'] };

describe('planRuleApplication', () => {
  it('says what would change, and what it would cost', () => {
    const plan = planRuleApplication(rule, [
      match({ id: 'a' }),
      match({ id: 'b' }),
      // Two entries of the same week: one bucket file, and saying "2 records"
      // while rewriting one file (or the reverse) is what `ADR-0119` refused.
      match({ id: 'c', path: 'journal/2026/2026-09-21.org' }),
    ]);

    expect(plan.matches).toBe(3);
    expect(plan.changes.map((change) => change.id)).toEqual(['a', 'b', 'c']);
    expect(plan.changes[0]?.adds).toEqual(['会议', '待跟进']);
    expect(plan.files).toBe(2);
    expect(plan.alreadyTagged).toBe(0);
  });

  it('leaves a document that already has every tag out of the work', () => {
    // The write would change nothing, and counting it as work would make the
    // number the reader is deciding on untrue.
    const plan = planRuleApplication(rule, [
      match({ id: 'a', tags: ['会议', '待跟进'] }),
      match({ id: 'b', tags: ['会议'] }),
    ]);

    expect(plan.alreadyTagged).toBe(1);
    expect(plan.changes).toEqual([
      expect.objectContaining({ id: 'b', adds: ['待跟进'] }),
    ]);
    // Only the file that would actually change is counted.
    expect(plan.files).toBe(1);
  });

  it('compares tags without caring about case', () => {
    // A document that says `#API` has `api`, and a rule that says `API` means it.
    const plan = planRuleApplication({ name: '接口', add: ['API'] }, [
      match({ id: 'a', tags: ['api'] }),
    ]);

    expect(plan.changes).toEqual([]);
    expect(plan.alreadyTagged).toBe(1);
  });

  it('normalises what it says it would write', () => {
    // The plan shows the words a write would put in the file, not the ones the
    // rule was typed with.
    const plan = planRuleApplication({ name: 'x', add: ['  会议  ', '会议'] }, [
      match({ id: 'a' }),
    ]);

    expect(plan.adds).toEqual(['会议']);
    expect(plan.changes[0]?.adds).toEqual(['会议']);
  });

  it('plans nothing when the condition matched nothing', () => {
    const plan = planRuleApplication(rule, []);

    expect(plan).toMatchObject({ matches: 0, changes: [], alreadyTagged: 0, files: 0 });
  });
});
