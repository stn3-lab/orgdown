import { describe, expect, it } from 'vitest';
import {
  addToMyDay,
  emptyMyDay,
  MY_DAY_FILE,
  parseMyDay,
  pruneMyDay,
  removeFromMyDay,
  serializeMyDay,
  taskKey,
} from './my-day';

const TODAY = '2026-09-14';

describe('taskKey', () => {
  it('identifies a task by where it is written', () => {
    expect(taskKey({ kind: 'journal', id: 'abc', lineIndex: 4 })).toBe('journal:abc:4');
  });
});

describe('parseMyDay', () => {
  it('reads a list saved today', () => {
    const saved = serializeMyDay({ day: TODAY, keys: ['journal:abc:4'] });

    expect(parseMyDay(saved, TODAY)).toEqual({ day: TODAY, keys: ['journal:abc:4'] });
  });

  it('discards a list saved on another day', () => {
    // "Today's plan" that survives the night is not today's plan.
    const saved = serializeMyDay({ day: '2026-09-13', keys: ['journal:abc:4'] });

    expect(parseMyDay(saved, TODAY)).toEqual(emptyMyDay(TODAY));
  });

  it('treats a missing or malformed file as an empty day', () => {
    // Never keep someone out of their tasks because a convenience failed.
    expect(parseMyDay(null, TODAY)).toEqual(emptyMyDay(TODAY));
    expect(parseMyDay('{ not json', TODAY)).toEqual(emptyMyDay(TODAY));
    expect(parseMyDay('[]', TODAY)).toEqual(emptyMyDay(TODAY));
    expect(parseMyDay('{"day":"2026-09-14"}', TODAY)).toEqual(emptyMyDay(TODAY));
  });

  it('ignores entries that are not keys', () => {
    expect(parseMyDay('{"day":"2026-09-14","keys":["a",7,null]}', TODAY).keys).toEqual(['a']);
  });
});

describe('addToMyDay and removeFromMyDay', () => {
  it('keeps the order tasks were added in', () => {
    const one = addToMyDay(emptyMyDay(TODAY), 'a');
    const two = addToMyDay(one, 'b');

    expect(two.keys).toEqual(['a', 'b']);
  });

  it('does not add the same task twice', () => {
    const once = addToMyDay(emptyMyDay(TODAY), 'a');

    expect(addToMyDay(once, 'a')).toBe(once);
  });

  it('takes a task off the list', () => {
    const list = addToMyDay(addToMyDay(emptyMyDay(TODAY), 'a'), 'b');

    expect(removeFromMyDay(list, 'a').keys).toEqual(['b']);
    expect(removeFromMyDay(list, 'missing').keys).toEqual(['a', 'b']);
  });
});

describe('pruneMyDay', () => {
  it('drops keys whose task is gone', () => {
    const list = { day: TODAY, keys: ['a', 'b', 'c'] };

    expect(pruneMyDay(list, new Set(['b'])).keys).toEqual(['b']);
  });
});

describe('the file it is stored in', () => {
  it('lives beside the workspace, not inside the notes', () => {
    // Which tasks I am doing today is a decision, not content (ADR-0002).
    expect(MY_DAY_FILE).toBe('.orgdown/my-day.json');
  });
});
