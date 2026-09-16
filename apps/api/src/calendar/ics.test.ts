import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs, parseIcsDateTime, unfoldIcs } from './ics.ts';

/** A one-event feed, for the tests that only care about the event. */
const feedOf = (...lines: readonly string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join(
    '\r\n',
  );

const SEPTEMBER = { from: '2026-09-01', to: '2026-10-01' };

describe('unfoldIcs', () => {
  it('joins a line that continues the one before it', () => {
    assert.deepEqual(unfoldIcs('SUMMARY:one\r\n  two\r\nUID:x'), ['SUMMARY:one two', 'UID:x']);
  });
});

describe('parseIcsDateTime', () => {
  it('reads a date, a floating moment and a UTC moment', () => {
    assert.deepEqual(parseIcsDateTime('20260914'), { day: '2026-09-14', minutes: null });
    assert.deepEqual(parseIcsDateTime('20260914T093000'), {
      day: '2026-09-14',
      minutes: 9 * 60 + 30,
    });
    // A UTC stamp is a real moment, so it is converted to the reader's clock.
    const utc = parseIcsDateTime('20260914T093000Z');
    const expected = new Date(Date.UTC(2026, 8, 14, 9, 30));
    assert.equal(utc?.minutes, expected.getHours() * 60 + expected.getMinutes());
  });

  it('refuses something that is not a date', () => {
    assert.equal(parseIcsDateTime('tomorrow'), null);
  });
});

describe('parseIcs', () => {
  it('reads an event with its identity, name, place and description', () => {
    const feed = parseIcs(
      [
        'BEGIN:VCALENDAR',
        'X-WR-CALNAME:工作',
        'BEGIN:VEVENT',
        'UID:standup@example.com',
        'SUMMARY:每日站会',
        'LOCATION:三楼会议室',
        'DESCRIPTION:带上\\n上周的数字',
        'DTSTART;TZID=Asia/Shanghai:20260914T093000',
        'DTEND;TZID=Asia/Shanghai:20260914T094500',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
      SEPTEMBER,
    );

    assert.equal(feed.name, '工作');
    assert.equal(feed.truncated, false);
    assert.deepEqual(feed.events, [
      {
        uid: 'standup@example.com',
        summary: '每日站会',
        location: '三楼会议室',
        description: '带上\n上周的数字',
        day: '2026-09-14',
        startMinutes: 9 * 60 + 30,
        endMinutes: 9 * 60 + 45,
      },
    ]);
  });

  it('reads an all-day event as a day with no hour', () => {
    const feed = parseIcs(
      feedOf('UID:holiday', 'SUMMARY:假期', 'DTSTART;VALUE=DATE:20260921'),
      SEPTEMBER,
    );

    assert.equal(feed.events[0]?.startMinutes, null);
    assert.equal(feed.events[0]?.day, '2026-09-21');
  });

  it('keeps only what falls inside the window', () => {
    const feed = parseIcs(
      feedOf('UID:outside', 'SUMMARY:别的事', 'DTSTART:20261101T090000'),
      SEPTEMBER,
    );

    assert.deepEqual(feed.events, []);
  });

  it('expands a weekly rule with BYDAY, and skips the exclusions', () => {
    const feed = parseIcs(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'UID:class@example.com',
        'SUMMARY:课程',
        'DTSTART:20260907T140000',
        'DTEND:20260907T150000',
        'RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;COUNT=6',
        'EXDATE:20260909T140000',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
      SEPTEMBER,
    );

    // Mondays and Wednesdays from the 7th, six occurrences, minus the excluded
    // Wednesday — and the end time travels with each one.
    assert.deepEqual(
      feed.events.map((event) => event.day),
      ['2026-09-07', '2026-09-14', '2026-09-16', '2026-09-21', '2026-09-23'],
    );
    assert.equal(feed.events[0]?.endMinutes, 15 * 60);
  });

  it('stops a daily rule at UNTIL, and a monthly one at a month without its day', () => {
    const daily = parseIcs(
      feedOf('UID:d', 'SUMMARY:每天', 'DTSTART:20260901T080000', 'RRULE:FREQ=DAILY;UNTIL=20260903T235959Z'),
      SEPTEMBER,
    );
    /*
     * **`UNTIL` is an instant and an occurrence is local**, so which calendar
     * day is the last one depends on where the machine is: at 08:00 local, the
     * fourth's occurrence is before `20260903T235959Z` east of UTC+8 and after
     * it in the west. Both are right, which is why this asserts the days that
     * cannot be otherwise and the length the rule can have — the version that
     * named exactly September 1–3 passed in Shanghai and failed in Kiritimati.
     */
    assert.deepEqual(
      daily.events.slice(0, 3).map((event) => event.day),
      ['2026-09-01', '2026-09-02', '2026-09-03'],
    );
    assert.ok(
      daily.events.length === 3 || daily.events.length === 4,
      `the rule stopped at the wrong place: ${daily.events.map((event) => event.day).join('、')}`,
    );

    const monthly = parseIcs(
      feedOf('UID:m', 'SUMMARY:每月31号', 'DTSTART:20260131T080000', 'RRULE:FREQ=MONTHLY'),
      { from: '2026-01-01', to: '2026-06-01' },
    );
    // February and April have no 31st; those months simply have no occurrence.
    assert.deepEqual(
      monthly.events.map((event) => event.day),
      ['2026-01-31', '2026-03-31', '2026-05-31'],
    );
  });

  it('shows an event once when its rule is one this reader does not follow', () => {
    const feed = parseIcs(
      feedOf('UID:odd', 'SUMMARY:奇怪的规则', 'DTSTART:20260914T090000', 'RRULE:FREQ=MONTHLY;BYSETPOS=-1;BYDAY=FR'),
      SEPTEMBER,
    );

    assert.equal(feed.events.length, 1);
    assert.equal(feed.events[0]?.day, '2026-09-14');
  });

  it('stands in a name for an event the feed left untitled or unidentified', () => {
    const feed = parseIcs(feedOf('DTSTART:20260914T090000'), SEPTEMBER);

    assert.equal(feed.events[0]?.summary, '（无标题）');
    assert.match(feed.events[0]?.uid ?? '', /@2026-09-14$/);
  });

  it('reads a feed with no calendar name, and one that is empty', () => {
    assert.equal(parseIcs(feedOf('UID:a', 'DTSTART:20260914T090000'), SEPTEMBER).name, null);
    assert.deepEqual(parseIcs('BEGIN:VCALENDAR\r\nEND:VCALENDAR', SEPTEMBER).events, []);
  });
});
