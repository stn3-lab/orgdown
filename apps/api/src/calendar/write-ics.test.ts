import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseIcs } from './ics.ts';
import { escapeIcsText, foldIcsLine, writeIcs, type IcsEvent } from './write-ics.ts';

/** The feed's own identity, the same in every case here. */
const OPTIONS = {
  name: 'OrgDown · 日程',
  stamp: new Date('2026-09-14T01:00:00.000Z'),
  timeZone: 'Asia/Shanghai',
};

/** One timed event. */
const meeting: IcsEvent = {
  uid: 'journal:demo-1:stamp:3:0:0',
  summary: '周会',
  day: '2026-09-14',
  startMinutes: 11 * 60,
  endMinutes: 12 * 60,
};

test('writes a calendar the reader can read back', () => {
  // The two halves of the connector are one format, so the strongest thing a
  // writer can be asked is whether its own reader understands it.
  const text = writeIcs([meeting], OPTIONS);
  const feed = parseIcs(text, { from: '2026-09-01', to: '2026-10-01' });

  assert.equal(feed.truncated, false);
  assert.equal(feed.events.length, 1);
  assert.equal(feed.events[0]?.summary, '周会');
  assert.equal(feed.events[0]?.day, '2026-09-14');
  assert.equal(feed.events[0]?.startMinutes, 11 * 60);
  assert.equal(feed.events[0]?.endMinutes, 12 * 60);
  assert.equal(feed.events[0]?.uid, 'journal:demo-1:stamp:3:0:0@orgdown');
});

test('writes a whole day as a day, not as a moment at midnight', () => {
  const text = writeIcs(
    [{ ...meeting, uid: 'task-1', day: '2026-09-18', startMinutes: null, endMinutes: null }],
    OPTIONS,
  );

  // `DTEND` is exclusive in the format: the day after is how a day-long event
  // says "this day and no more".
  assert.match(text, /DTSTART;VALUE=DATE:20260918\r\n/);
  assert.match(text, /DTEND;VALUE=DATE:20260919\r\n/);
});

test('leaves a moment without a duration', () => {
  const text = writeIcs(
    [{ ...meeting, uid: 'moment', startMinutes: 9 * 60, endMinutes: null }],
    OPTIONS,
  );

  assert.match(text, /DTSTART;TZID=Asia\/Shanghai:20260914T090000/);
  assert.doesNotMatch(text, /DTEND/);
});

test('names the zone instead of converting the wall clock', () => {
  const text = writeIcs([meeting], OPTIONS);

  // The file said 11:00 and the reader should see 11:00 — the times leave with a
  // `TZID` and a `VTIMEZONE` that names a zone every client already knows.
  assert.match(text, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Shanghai\r\n/);
  assert.match(text, /TZOFFSETTO:\+0800\r\n/);
  assert.doesNotMatch(text, /DTSTART:20260914T030000Z/);
});

test('escapes the text a subscriber will read', () => {
  assert.equal(escapeIcsText('a, b; c\\d\ne'), 'a\\, b\\; c\\\\d\\ne');

  const text = writeIcs([{ ...meeting, summary: '读深度工作, 写笔记; 两件事' }], OPTIONS);
  assert.match(text, /SUMMARY:读深度工作\\, 写笔记\\; 两件事\r\n/);
  // A comma inside a value must not arrive as a list of two.
  assert.equal(
    parseIcs(text, { from: '2026-09-01', to: '2026-10-01' }).events[0]?.summary,
    '读深度工作, 写笔记; 两件事',
  );

  /*
   * Full-width punctuation is not punctuation in this format: only the ASCII
   * `,` and `;` separate values, so a Chinese sentence keeps its own marks and
   * the escaping stays out of the user's text.
   */
  const chinese = writeIcs([{ ...meeting, summary: '读《深度工作》，写笔记；两件事' }], OPTIONS);
  assert.match(chinese, /SUMMARY:读《深度工作》，写笔记；两件事\r\n/);
});

test('folds a long line at 75 octets, counting bytes', () => {
  // Chinese is three octets a character: a folder that counted characters would
  // write a line three times the limit and a client would refuse the feed.
  const long = `SUMMARY:${'很长的标题'.repeat(20)}`;
  const folded = foldIcsLine(long);

  assert.ok(folded.length > 1);
  for (const line of folded) {
    assert.ok(Buffer.from(line, 'utf8').length <= 75, line);
    assert.ok(!line.startsWith('\uFFFD'));
  }
  assert.equal(folded.slice(1).every((line) => line.startsWith(' ')), true);
  assert.equal(folded.map((line) => (line.startsWith(' ') ? line.slice(1) : line)).join(''), long);
});

test('writes CRLF line endings and ends the document', () => {
  const text = writeIcs([meeting], OPTIONS);

  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.equal(text.split('\r\n').some((line) => line.includes('\n')), false);
});

test('writes an empty calendar when there is nothing to publish', () => {
  const text = writeIcs([], OPTIONS);

  assert.equal(parseIcs(text, { from: '2026-09-01', to: '2026-10-01' }).events.length, 0);
  // Still a calendar: a subscriber that finds no events has to be able to fetch
  // something, and an empty feed is how a calendar says "nothing, this week".
  assert.match(text, /BEGIN:VCALENDAR/);
});
