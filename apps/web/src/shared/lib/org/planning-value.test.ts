import { describe, expect, it } from 'vitest';
import { planningValueOf } from './planning-value';

describe('planningValueOf', () => {
  it('says a deadline in words, with the day it falls on', () => {
    const value = planningValueOf('  DEADLINE: <2026-09-21 Mon>', '2026-09-14');
    /*
     * The countdown is off (`0` days of warning): 「还有 N 天」 is a question about
     * today, and a document read in a month should not be quoting a number it no
     * longer means.
     */
    expect(value).toMatchObject({ label: '截止 9月21日', note: null, tone: 'soon' });
  });

  it('says a scheduled day as a plan rather than a promise', () => {
    const value = planningValueOf('  SCHEDULED: <2026-09-15 Tue>', '2026-09-14');
    expect(value).toMatchObject({ label: '计划 明天', tone: 'soon' });
  });

  it('says what is late, because that is a fact about the date', () => {
    const value = planningValueOf('  DEADLINE: <2026-09-13 Sun>', '2026-09-14');
    // Lateness is a fact about the date itself, so it is said in the sentence —
    // `note` is the *other* date's half, and this line has only one.
    expect(value!.label).toBe('截止 昨天 · 逾期 1 天');
    expect(value!.tone).toBe('overdue');
  });

  it('reads a repeater rather than losing it', () => {
    expect(planningValueOf('  SCHEDULED: <2026-09-15 Tue +1w>', '2026-09-14')?.repeater).toBe(
      '+1w',
    );
  });

  it('says nothing about a line that states no date', () => {
    // `CLOSED:` alone is a record of what happened, not an answer to "when".
    expect(planningValueOf('  CLOSED: [2026-09-14 Mon 09:12]', '2026-09-14')).toBeNull();
    expect(planningValueOf('开会 <2026-09-21 Mon>', '2026-09-14')).toBeNull();
  });
});
