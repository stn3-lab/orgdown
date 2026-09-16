import { describe, expect, it } from 'vitest';
import { completedTaskNudge, type CompletedTask } from './completed-task-review';

/** A finished task. */
const task = (closedDay: string, overrides: Partial<CompletedTask> = {}): CompletedTask => ({
  kind: 'journal',
  id: 'entry-1',
  label: '把报告交出去',
  text: '写交报告的复盘',
  closedDay,
  ...overrides,
});

const nothingSeen = new Set<string>();

describe('completedTaskNudge', () => {
  it('waits a week before saying anything', () => {
    // Finishing something is not the moment to review it: the work has to have
    // had a chance to show what it was worth.
    expect(
      completedTaskNudge([task('2026-09-14')], { today: '2026-09-15', seen: nothingSeen }),
    ).toBeNull();
    expect(
      completedTaskNudge([task('2026-09-08')], { today: '2026-09-15', seen: nothingSeen }),
    ).toMatchObject({ title: '写交报告的复盘' });
  });

  it('says how long it has been', () => {
    const nudge = completedTaskNudge([task('2026-09-08')], {
      today: '2026-09-15',
      seen: nothingSeen,
    });

    expect(nudge?.detail).toContain('完成于 2026-09-08');
    expect(nudge?.detail).toContain('7 天');
  });

  it('offers the one finished most recently', () => {
    const nudge = completedTaskNudge([task('2026-08-01', { text: '很久以前' }), task('2026-09-08')], {
      today: '2026-09-15',
      seen: nothingSeen,
    });

    expect(nudge?.title).toBe('写交报告的复盘');
  });

  it('takes the wait it was given', () => {
    // A month is the other number the PRD names, for somebody who wants less
    // interruption.
    expect(
      completedTaskNudge([task('2026-09-08')], {
        today: '2026-09-15',
        afterDays: 30,
        seen: nothingSeen,
      }),
    ).toBeNull();
  });

  it('says it once', () => {
    const nudge = completedTaskNudge([task('2026-09-08')], {
      today: '2026-09-15',
      seen: nothingSeen,
    });

    expect(
      completedTaskNudge([task('2026-09-08')], {
        today: '2026-09-15',
        seen: new Set([nudge?.id ?? '']),
      }),
    ).toBeNull();
  });

  it('leaves a task the file does not date alone', () => {
    // A checkbox finished before `CLOSED:` was written has no day, and a guess
    // would be one the user cannot check.
    expect(completedTaskNudge([task('')], { today: '2026-09-15', seen: nothingSeen })).toBeNull();
  });

  it('leads to the document the task lives in', () => {
    expect(
      completedTaskNudge([task('2026-09-08')], { today: '2026-09-15', seen: nothingSeen })?.href,
    ).toBe('/timeline?review=task&kind=journal&id=entry-1');
    expect(
      completedTaskNudge([task('2026-09-08', { kind: 'note', id: 'report' })], {
        today: '2026-09-15',
        seen: nothingSeen,
      })?.href,
    ).toBe('/timeline?review=task&kind=note&id=report');
  });
});
