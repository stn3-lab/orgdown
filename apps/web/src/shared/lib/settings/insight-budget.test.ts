import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INSIGHT_BUDGET,
  INSIGHT_BUDGET_MAX,
  INSIGHT_KINDS,
  insightLimit,
  parseInsightBudget,
} from './insight-budget';

/*
 * One number per kind of suggestion (`F-IA-005` AC32). What matters: nothing
 * said means today's ceilings, zero is a real answer ("stop asking me"), and a
 * corrupt number costs that one kind and not the file.
 */
describe('the insight budget', () => {
  it('gives every kind its old ceiling when nothing is set', () => {
    expect(parseInsightBudget(undefined)).toEqual(DEFAULT_INSIGHT_BUDGET);
    expect(parseInsightBudget({})).toEqual(DEFAULT_INSIGHT_BUDGET);
    expect(new Set(INSIGHT_KINDS).size).toBe(5);
  });

  it('keeps zero, which means the application stops asking', () => {
    expect(parseInsightBudget({ revisits: 0 }).revisits).toBe(0);
  });

  it('clamps to what a list may be, from both ends', () => {
    expect(parseInsightBudget({ gaps: 99 }).gaps).toBe(INSIGHT_BUDGET_MAX);
    expect(parseInsightBudget({ gaps: -3 }).gaps).toBe(0);
    expect(parseInsightBudget({ gaps: 4.7 }).gaps).toBe(4);
  });

  it('falls back per kind, not for the whole file', () => {
    const budget = parseInsightBudget({ oldKnowledge: 'lots', themes: 2 });

    expect(budget.oldKnowledge).toBe(DEFAULT_INSIGHT_BUDGET.oldKnowledge);
    expect(budget.themes).toBe(2);
    expect(budget.gaps).toBe(DEFAULT_INSIGHT_BUDGET.gaps);
  });

  it('reads a budget that is not an object at all as the defaults', () => {
    expect(parseInsightBudget('nonsense')).toEqual(DEFAULT_INSIGHT_BUDGET);
    expect(parseInsightBudget(null)).toEqual(DEFAULT_INSIGHT_BUDGET);
  });

  it('answers for a caller holding settings that predate the setting', () => {
    expect(insightLimit(undefined, 'revisits')).toBe(DEFAULT_INSIGHT_BUDGET.revisits);
    expect(insightLimit(parseInsightBudget({ revisits: 0 }), 'revisits')).toBe(0);
  });
});
