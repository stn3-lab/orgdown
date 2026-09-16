import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACTIVITY_DIRECTORY, activityFileOf, activitySampleLine } from '@orgdown/orgdown-core';
import {
  lastSampleOf,
  pruneActivity,
  recordActivity,
  sampleOf,
  type ActivityMoment,
} from './recorder.js';

/** An empty workspace directory. */
const workspaceNow = (): string => mkdtempSync(join(tmpdir(), 'orgdown-activity-'));

/** A moment, with what was in front spelled out. */
const moment = (
  hour: number,
  minute: number,
  app: string | null,
  extra: Partial<ActivityMoment> = {},
): ActivityMoment => ({
  now: new Date(2026, 8, 16, hour, minute, 0),
  idleSeconds: 0,
  front: { facts: { app, windowTitle: null }, withheld: false },
  ...extra,
});

describe('sampleOf', () => {
  it('carries the application, the moment and whether the machine was idle', () => {
    expect(sampleOf(moment(10, 0, 'com.apple.dt.Xcode'))).toEqual({
      at: new Date(2026, 8, 16, 10, 0, 0).toISOString(),
      app: 'com.apple.dt.Xcode',
      idle: false,
    });
  });

  it('counts two untouched minutes as away, and one as there', () => {
    // The threshold has one home: a minute of reading a page is not "away".
    expect(sampleOf(moment(10, 0, 'firefox', { idleSeconds: 60 })).idle).toBe(false);
    expect(sampleOf(moment(10, 0, 'firefox', { idleSeconds: 120 })).idle).toBe(true);
  });

  it('says that the deny list refused, and nothing about what it refused', () => {
    // `ADR-0012` §5: an application the user protected may not appear — not even
    // as a name in a log written while they were away from the keyboard.
    const sample = sampleOf(
      moment(10, 0, null, {
        front: { facts: { app: 'com.1password.1password', windowTitle: null }, withheld: true },
      }),
    );

    expect(sample).toEqual({
      at: new Date(2026, 8, 16, 10, 0, 0).toISOString(),
      app: null,
      idle: false,
      withheld: true,
    });
  });

  it('keeps a window title the platform gave, and never invents one', () => {
    expect(
      sampleOf(
        moment(10, 0, 'firefox', {
          front: { facts: { app: 'firefox', windowTitle: '间隔重复 - 维基百科' }, withheld: false },
        }),
      ).windowTitle,
    ).toBe('间隔重复 - 维基百科');
    expect(sampleOf(moment(10, 0, 'firefox')).windowTitle).toBeUndefined();
  });
});

describe('recordActivity', () => {
  it('writes the day’s first sample into the day’s own file', async () => {
    const root = workspaceNow();
    try {
      const outcome = await recordActivity(root, sampleOf(moment(10, 0, 'firefox')));

      expect(outcome).toMatchObject({ written: true, file: activityFileOf('2026-09-16') });
      expect(readFileSync(join(root, outcome.file), 'utf8')).toBe(
        activitySampleLine(sampleOf(moment(10, 0, 'firefox'))),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('says nothing when nothing changed', async () => {
    const root = workspaceNow();
    try {
      await recordActivity(root, sampleOf(moment(10, 0, 'firefox')));
      const again = await recordActivity(root, sampleOf(moment(10, 1, 'firefox')));

      expect(again.written).toBe(false);
      expect(readFileSync(join(root, activityFileOf('2026-09-16')), 'utf8').trim().split('\n')).toHaveLength(
        1,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reads the last sample from the file, not from a memory of the run', async () => {
    /*
     * The shell restarts; the record does not. A last-sample that only lived in
     * memory would write a duplicate line at every launch.
     */
    const root = workspaceNow();
    try {
      mkdirSync(join(root, ACTIVITY_DIRECTORY), { recursive: true });
      writeFileSync(
        join(root, activityFileOf('2026-09-16')),
        activitySampleLine(sampleOf(moment(10, 0, 'firefox'))),
        'utf8',
      );

      await expect(lastSampleOf(root, '2026-09-16')).resolves.toMatchObject({ app: 'firefox' });
      const outcome = await recordActivity(root, sampleOf(moment(10, 1, 'firefox')));
      expect(outcome.written).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('survives a file with a torn line at the end', async () => {
    const root = workspaceNow();
    try {
      mkdirSync(join(root, ACTIVITY_DIRECTORY), { recursive: true });
      writeFileSync(
        join(root, activityFileOf('2026-09-16')),
        `${activitySampleLine(sampleOf(moment(10, 0, 'firefox')))}{"at":"2026-09-16T02:1`,
        'utf8',
      );

      // The last *readable* line is what counts, and the tear is not a reason to
      // stop recording.
      await expect(lastSampleOf(root, '2026-09-16')).resolves.toMatchObject({ app: 'firefox' });
      await expect(recordActivity(root, sampleOf(moment(10, 6, 'firefox')))).resolves.toMatchObject({
        written: true,
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('pruneActivity', () => {
  it('deletes the days past the window and keeps the rest', async () => {
    const root = workspaceNow();
    try {
      mkdirSync(join(root, ACTIVITY_DIRECTORY), { recursive: true });
      for (const day of ['2026-08-01', '2026-09-01', '2026-09-16']) {
        writeFileSync(join(root, activityFileOf(day)), '', 'utf8');
      }

      await expect(pruneActivity(root, '2026-09-16', 30)).resolves.toBe(1);
      await expect(readFileSync(join(root, activityFileOf('2026-09-01')), 'utf8')).toBe('');
      expect(() => readFileSync(join(root, activityFileOf('2026-08-01')), 'utf8')).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('never deletes a file this rule does not recognise', async () => {
    const root = workspaceNow();
    try {
      mkdirSync(join(root, ACTIVITY_DIRECTORY), { recursive: true });
      writeFileSync(join(root, ACTIVITY_DIRECTORY, 'notes.txt'), 'mine', 'utf8');

      await expect(pruneActivity(root, '2026-09-16', 1)).resolves.toBe(0);
      await expect(readFileSync(join(root, ACTIVITY_DIRECTORY, 'notes.txt'), 'utf8')).toBe('mine');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does nothing when there is no activity directory at all', async () => {
    const root = workspaceNow();
    try {
      await expect(pruneActivity(root, '2026-09-16')).resolves.toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
