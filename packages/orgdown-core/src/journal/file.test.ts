import { describe, expect, it } from 'vitest';
import {
  appendJournalEntry,
  bucketForEntry,
  createJournalEntry,
  moveJournalEntry,
  readJournalEntries,
  removeJournalEntry,
  setJournalEntryPlanning,
  updateJournalEntry,
  type JournalEntryDraft,
} from './file.ts';
import { resolveJournalBucket } from './paths.ts';

/** Local-time constructor so assertions do not depend on the machine timezone. */
const at = (year: number, month: number, day: number, hour = 9, minute = 15): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

const draftOf = (
  content: string,
  overrides: Partial<JournalEntryDraft> = {},
): JournalEntryDraft => {
  const draft = createJournalEntry(content, { id: 'entry-1', now: at(2026, 9, 7) });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { ...draft, ...overrides };
};

const WEEKLY = resolveJournalBucket(new Date(2026, 8, 7), 'weekly');

describe('createJournalEntry', () => {
  it('rejects content that is empty after trimming', () => {
    expect(createJournalEntry('  \n ')).toBeNull();
  });

  it('normalises line endings and trims blank edges', () => {
    const draft = createJournalEntry('\r\n  hello\r\nworld  \r\n', {
      id: 'a',
      now: at(2026, 9, 7),
    });

    expect(draft?.content).toBe('hello\nworld');
  });
});

describe('appendJournalEntry', () => {
  it('creates the file, the date section and the entry', () => {
    const text = appendJournalEntry('', draftOf('Buy oat milk\n- two litres'), WEEKLY);

    expect(text).toBe(
      [
        '#+TITLE: 2026-09-07',
        '',
        '* 2026-09-07',
        '** 09:15 Buy oat milk',
        '  :PROPERTIES:',
        '  :ID: entry-1',
        `  :CREATED: ${at(2026, 9, 7)}`,
        `  :UPDATED: ${at(2026, 9, 7)}`,
        '  :END:',
        '  - two litres',
        '',
      ].join('\n'),
    );
  });

  it('groups captures from the same day under one date heading', () => {
    const first = appendJournalEntry('', draftOf('First'), WEEKLY);
    const second = appendJournalEntry(
      first,
      draftOf('Second', { id: 'entry-2' }),
      WEEKLY,
    );

    expect(second.match(/^\* 2026-09-07$/gm)).toHaveLength(1);
    expect(readJournalEntries(second).map((entry) => entry.content)).toEqual([
      'First',
      'Second',
    ]);
  });

  it('keeps a section newest-first when a later capture arrives', () => {
    const first = appendJournalEntry('', draftOf('Earlier'), WEEKLY);
    const second = appendJournalEntry(
      first,
      draftOf('Later', { id: 'entry-2', createdAt: at(2026, 9, 7, 21, 40), updatedAt: at(2026, 9, 7, 21, 40) }),
      WEEKLY,
    );

    expect(readJournalEntries(second).map((entry) => entry.content)).toEqual(['Later', 'Earlier']);
  });

  it('places a backfilled capture after the newer ones', () => {
    const first = appendJournalEntry('', draftOf('Now'), WEEKLY);
    const second = appendJournalEntry(
      first,
      draftOf('This morning', {
        id: 'entry-2',
        createdAt: at(2026, 9, 7, 7, 0),
        updatedAt: at(2026, 9, 7, 7, 0),
      }),
      WEEKLY,
    );

    expect(readJournalEntries(second).map((entry) => entry.content)).toEqual([
      'Now',
      'This morning',
    ]);
  });

  it('starts a new section for a different day', () => {
    const first = appendJournalEntry('', draftOf('Monday'), WEEKLY);
    const second = appendJournalEntry(
      first,
      draftOf('Tuesday', { id: 'entry-2', createdAt: at(2026, 9, 8), updatedAt: at(2026, 9, 8) }),
      WEEKLY,
    );

    // Newest section first, matching the order the journal is read in.
    expect(second.match(/^\* \d{4}-\d{2}-\d{2}$/gm)).toEqual(['* 2026-09-08', '* 2026-09-07']);
  });

  it('writes entries at depth one for a daily bucket', () => {
    const daily = resolveJournalBucket(new Date(2026, 8, 7), 'daily');
    const text = appendJournalEntry('', draftOf('Only entry'), daily);

    expect(text).toContain('* 09:15 Only entry');
    expect(text).not.toContain('** 09:15');
  });

  it('preserves hand-written content byte for byte', () => {
    const handWritten = [
      '#+TITLE: My journal',
      '',
      '* 2026-09-07',
      'Notes I typed in Emacs.',
      '',
      '* 2026-09-08',
      'More notes.',
      '',
    ].join('\n');

    const after = appendJournalEntry(handWritten, draftOf('Captured later'), WEEKLY);

    // Everything the user wrote is still present, unchanged.
    for (const line of handWritten.trimEnd().split('\n')) {
      expect(after).toContain(line);
    }
    expect(readJournalEntries(after).map((entry) => entry.content)).toEqual(['Captured later']);
  });

  it('routes an entry to the bucket that contains its timestamp', () => {
    const draft = draftOf('New year', {
      createdAt: at(2027, 1, 1, 22, 0),
      updatedAt: at(2027, 1, 1, 22, 0),
    });

    expect(bucketForEntry(draft, 'weekly').id).toBe('2026-12-28');
  });
});

describe('readJournalEntries', () => {
  it('round-trips multi-line content', () => {
    const text = appendJournalEntry('', draftOf('Heading\n- item\n\nsecond paragraph'), WEEKLY);
    const [entry] = readJournalEntries(text);

    expect(entry.content).toBe('Heading\n- item\n\nsecond paragraph');
    expect(entry.day).toBe('2026-09-07');
  });

  it('keeps the heading level that carries each managed entry', () => {
    const weekly = appendJournalEntry('', draftOf('Weekly entry'), WEEKLY);
    const daily = appendJournalEntry(
      '',
      draftOf('Daily entry'),
      resolveJournalBucket(new Date(2026, 8, 7), 'daily'),
    );

    expect(readJournalEntries(weekly)[0]?.headlineLevel).toBe(2);
    expect(readJournalEntries(daily)[0]?.headlineLevel).toBe(1);
  });

  it('ignores headlines that are not managed entries', () => {
    const text = ['#+TITLE: x', '', '* A hand-written heading', 'text', ''].join('\n');

    expect(readJournalEntries(text)).toEqual([]);
  });

  it('keeps a user time prefix that does not match the capture time', () => {
    // The user really did type "07:00 standup"; the capture happened at 09:15.
    const text = [
      '#+TITLE: 2026-09-07',
      '',
      '* 2026-09-07',
      '** 09:15 07:00 standup',
      ':PROPERTIES:',
      ':ID: entry-1',
      `:CREATED: ${at(2026, 9, 7)}`,
      `:UPDATED: ${at(2026, 9, 7)}`,
      ':END:',
      '',
    ].join('\n');

    expect(readJournalEntries(text)[0].content).toBe('07:00 standup');
  });

  it('reads the optional source URL', () => {
    const text = appendJournalEntry(
      '',
      draftOf('Link', { sourceUrl: 'https://example.com' }),
      WEEKLY,
    );

    expect(readJournalEntries(text)[0].sourceUrl).toBe('https://example.com');
  });

  it('keeps a body line that looks like a headline', () => {
    // Without indentation this line becomes a real Org headline, which ends the
    // entry's subtree and silently truncates everything after it.
    const content = '阅读笔记\n* 这不是新标题\n后续内容';
    const text = appendJournalEntry('', draftOf(content), WEEKLY);

    expect(readJournalEntries(text)[0].content).toBe(content);
  });

  it('writes the block indented so the text stays unambiguous', () => {
    const text = appendJournalEntry('', draftOf('笔记\n* 陷阱\n结尾'), WEEKLY);

    expect(text).toContain('\n  * 陷阱\n');
  });

  it('keeps a tag written on the first line', () => {
    // The first line becomes the headline, and Org keeps its tags outside the
    // title — but the user typed them as part of the line.
    const content = 'Meeting :work:idea:';
    const text = appendJournalEntry('', draftOf(content), WEEKLY);

    expect(readJournalEntries(text)[0].content).toBe(content);
  });

  it('keeps first-line tags through an edit', () => {
    const first = appendJournalEntry('', draftOf('Meeting :work:'), WEEKLY);
    const edited = updateJournalEntry(first, 'entry-1', 'Meeting :work:\n- decide scope');

    // Writing the entry again must not silently drop the tags.
    expect(edited).toContain(':work:');
    expect(readJournalEntries(edited)[0].content).toBe('Meeting :work:\n- decide scope');
  });
});

describe('updateJournalEntry', () => {
  it('replaces the content, keeps the position and bumps :UPDATED:', () => {
    const first = appendJournalEntry('', draftOf('Original'), WEEKLY);
    const text = appendJournalEntry(first, draftOf('Second', { id: 'entry-2' }), WEEKLY);

    const edited = updateJournalEntry(text, 'entry-1', 'Edited', at(2026, 9, 9));
    const entries = readJournalEntries(edited);

    expect(entries.map((entry) => entry.content)).toEqual(['Edited', 'Second']);
    expect(entries[0].createdAt).toBe(at(2026, 9, 7));
    expect(entries[0].updatedAt).toBe(at(2026, 9, 9));
  });

  it('leaves the file untouched for an unknown id or empty content', () => {
    const text = appendJournalEntry('', draftOf('Original'), WEEKLY);

    expect(updateJournalEntry(text, 'missing', 'x')).toBe(text);
    expect(updateJournalEntry(text, 'entry-1', '   ')).toBe(text);
  });
});

describe('removeJournalEntry', () => {
  it('removes only the requested entry', () => {
    const first = appendJournalEntry('', draftOf('Keep me'), WEEKLY);
    const text = appendJournalEntry(first, draftOf('Delete me', { id: 'entry-2' }), WEEKLY);

    const after = removeJournalEntry(text, 'entry-2');

    expect(readJournalEntries(after).map((entry) => entry.content)).toEqual(['Keep me']);
  });

  it('leaves the file untouched for an unknown id', () => {
    const text = appendJournalEntry('', draftOf('Original'), WEEKLY);

    expect(removeJournalEntry(text, 'missing')).toBe(text);
  });
});

describe('moveJournalEntry', () => {
  const twoEntries = () => {
    const first = appendJournalEntry('', draftOf('First'), WEEKLY);
    return appendJournalEntry(first, draftOf('Second', { id: 'entry-2' }), WEEKLY);
  };

  it('moves an entry up past its neighbour', () => {
    const moved = moveJournalEntry(twoEntries(), 'entry-2', 'up');

    expect(readJournalEntries(moved).map((entry) => entry.content)).toEqual(['Second', 'First']);
  });

  it('moves an entry down past its neighbour', () => {
    const moved = moveJournalEntry(twoEntries(), 'entry-1', 'down');

    expect(readJournalEntries(moved).map((entry) => entry.content)).toEqual(['Second', 'First']);
  });

  it('does nothing at the boundary', () => {
    const text = twoEntries();

    expect(moveJournalEntry(text, 'entry-1', 'up')).toBe(text);
    expect(moveJournalEntry(text, 'entry-2', 'down')).toBe(text);
  });

  it('does nothing for an unknown id', () => {
    const text = twoEntries();

    expect(moveJournalEntry(text, 'missing', 'up')).toBe(text);
  });

  it('keeps the entry content intact through a move', () => {
    const first = appendJournalEntry('', draftOf('Multi\n- a\n- b'), WEEKLY);
    const text = appendJournalEntry(first, draftOf('Other', { id: 'entry-2' }), WEEKLY);

    const moved = moveJournalEntry(text, 'entry-1', 'down');

    expect(readJournalEntries(moved).map((entry) => entry.content)).toEqual([
      'Other',
      'Multi\n- a\n- b',
    ]);
  });

  it('does not move an entry across a date section', () => {
    const monday = appendJournalEntry('', draftOf('Monday'), WEEKLY);
    const tuesday = appendJournalEntry(
      monday,
      draftOf('Tuesday', { id: 'entry-2', createdAt: at(2026, 9, 8), updatedAt: at(2026, 9, 8) }),
      WEEKLY,
    );

    // Tuesday is the first entry of its own day, so "up" must be a no-op rather
    // than silently relocating it into Monday.
    expect(moveJournalEntry(tuesday, 'entry-2', 'up')).toBe(tuesday);
  });
});

describe('captured-from', () => {
  it('records where a capture was taken from', () => {
    const text = appendJournalEntry(
      '',
      draftOf('关于间隔重复的想法', { capturedFrom: 'orgdown://journal/8a1b' }),
      WEEKLY,
    );

    expect(text).toContain(':CAPTURED_FROM: orgdown://journal/8a1b');
    expect(readJournalEntries(text)[0]?.capturedFrom).toBe('orgdown://journal/8a1b');
  });

  it('writes nothing when the capture came from nowhere in particular', () => {
    const text = appendJournalEntry('', draftOf('凭空想到的'), WEEKLY);

    expect(text).not.toContain('CAPTURED_FROM');
    expect(readJournalEntries(text)[0]?.capturedFrom).toBeNull();
  });

  it('survives an edit that does not touch it', () => {
    const text = appendJournalEntry(
      '',
      draftOf('初稿', { capturedFrom: 'orgdown://note/reading-log' }),
      WEEKLY,
    );

    const edited = updateJournalEntry(text, 'entry-1', '改过的稿', at(2026, 9, 7, 10, 30));

    expect(readJournalEntries(edited)[0]?.capturedFrom).toBe('orgdown://note/reading-log');
    expect(readJournalEntries(edited)[0]?.content).toBe('改过的稿');
  });

  it('keeps the properties in a fixed order, so a diff shows only the change', () => {
    const text = appendJournalEntry(
      '',
      draftOf('有来源的捕捉', {
        sourceUrl: 'https://example.test/a',
        capturedFrom: 'orgdown://journal/x',
        capturedApp: 'com.apple.Safari',
        capturedWindow: '间隔重复 - 维基百科',
        proposedBy: 'word-count',
      }),
      WEEKLY,
    );
    const names = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^:[A-Z_]+:/.test(line))
      .map((line) => line.slice(1, line.indexOf(':', 1)));

    // Order is part of the contract: the drawer is read by people, and a diff
    // that reorders it on every write is noise in their version control.
    expect(names).toEqual([
      'PROPERTIES',
      'ID',
      'CREATED',
      'UPDATED',
      'SOURCE_URL',
      'CAPTURED_FROM',
      'CAPTURED_APP',
      'CAPTURED_WINDOW',
      'PROPOSED_BY',
      'END',
    ]);
  });

  it('remembers the calendar event a record was copied from', () => {
    /*
     * `ADR-0148`: a subscription is read-only and stored nowhere (`ADR-0037`
     * §2), and keeping one of its events means copying it into a file. What the
     * copy keeps is the *feed's* identifier, in a drawer property, so publishing
     * this workspace hands that identity back and a subscriber updates the event
     * it already has instead of being given a second one.
     */
    const text = appendJournalEntry(
      '',
      draftOf('和 Sam 对一下排期', { calendarUid: 'abc-123@example.com' }),
      WEEKLY,
    );

    expect(text).toContain(':CALENDAR_UID: abc-123@example.com');
    const [entry] = readJournalEntries(text);
    expect(entry?.calendarUid).toBe('abc-123@example.com');
    // In the drawer as written, like every other property a query can ask about.
    expect(entry?.properties.get('CALENDAR_UID')).toBe('abc-123@example.com');
  });

  it('treats a blank or multi-line calendar identity as absent', () => {
    const blank = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      calendarUid: '   ',
    });
    const wrapped = createJournalEntry('在想什么', {
      id: 'entry-2',
      now: at(2026, 9, 7),
      calendarUid: 'abc\nDEF: injected',
    });

    // A newline would end the drawer's line and turn the rest into structure.
    expect(blank?.calendarUid).toBeNull();
    expect(wrapped?.calendarUid).toBe('abc DEF: injected');
    expect(appendJournalEntry('', blank as JournalEntryDraft, WEEKLY)).not.toContain('CALENDAR_UID');
  });

  it('keeps the calendar identity through an edit, and through a re-write', () => {
    const text = appendJournalEntry(
      '',
      draftOf('和 Sam 对一下排期', { calendarUid: 'abc-123@example.com' }),
      WEEKLY,
    );

    const [entry] = readJournalEntries(
      updateJournalEntry(text, 'entry-1', '改期了', at(2026, 9, 7, 10, 30)),
    );

    expect(entry?.content).toBe('改期了');
    expect(entry?.calendarUid).toBe('abc-123@example.com');
  });

  it('flattens a window title to one line, so the drawer keeps its shape', () => {
    const draft = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      capturedWindow: '  第一行\n第二行\t第三行  ',
    });

    // A newline inside a value would end the drawer's line and turn the rest of
    // the title into the file's structure.
    expect(draft?.capturedWindow).toBe('第一行 第二行 第三行');
    expect(appendJournalEntry('', draft as JournalEntryDraft, WEEKLY)).toContain(
      ':CAPTURED_WINDOW: 第一行 第二行 第三行',
    );
  });

  it('caps a long window title rather than copying a document into the drawer', () => {
    const draft = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      capturedWindow: 'x'.repeat(400),
    });

    expect(draft?.capturedWindow).toHaveLength(120);
    expect(draft?.capturedWindow?.endsWith('…')).toBe(true);
  });

  it('records the application in front without decorating it', () => {
    const draft = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      capturedApp: '  com.apple.Safari\n',
    });

    expect(draft?.capturedApp).toBe('com.apple.Safari');
  });

  it('treats a blank application or title as absent, never as an empty property', () => {
    const draft = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      capturedApp: '   ',
      capturedWindow: '\n',
    });
    const text = appendJournalEntry('', draft as JournalEntryDraft, WEEKLY);

    expect(draft?.capturedApp).toBeNull();
    expect(draft?.capturedWindow).toBeNull();
    expect(text).not.toContain('CAPTURED_APP');
    expect(text).not.toContain('CAPTURED_WINDOW');
  });

  it('keeps the application and window through an edit', () => {
    const text = appendJournalEntry(
      '',
      draftOf('初稿', { capturedApp: 'firefox', capturedWindow: '一篇论文' }),
      WEEKLY,
    );

    const [entry] = readJournalEntries(
      updateJournalEntry(text, 'entry-1', '改过的稿', at(2026, 9, 7, 10, 30)),
    );

    expect(entry?.capturedApp).toBe('firefox');
    expect(entry?.capturedWindow).toBe('一篇论文');
  });

  it('remembers the plugin that proposed an entry, by its id', () => {
    /*
     * `ADR-0161`: a plugin proposes and the application writes (`ADR-0036`), so
     * the text that lands is the user's and it is also a suggestion somebody
     * else's program made. The drawer says whose — by **id**, not by name: a
     * name is what a list shows and an id is what survives a rename.
     */
    const text = appendJournalEntry(
      '',
      draftOf('把昨天那篇也读一遍', { proposedBy: 'word-count' }),
      WEEKLY,
    );

    expect(text).toContain(':PROPOSED_BY: word-count');
    const [entry] = readJournalEntries(text);
    expect(entry?.proposedBy).toBe('word-count');
    // In the drawer as written, like every other property a query can ask about.
    expect(entry?.properties.get('PROPOSED_BY')).toBe('word-count');
  });

  it('treats a blank or multi-line proposer as absent', () => {
    const blank = createJournalEntry('在想什么', {
      id: 'entry-1',
      now: at(2026, 9, 7),
      proposedBy: '   ',
    });
    const wrapped = createJournalEntry('在想什么', {
      id: 'entry-2',
      now: at(2026, 9, 7),
      proposedBy: 'word-count\n:ID: somebody-else',
    });

    // A newline would end the drawer's line and turn the rest into structure.
    expect(blank?.proposedBy).toBeNull();
    expect(wrapped?.proposedBy).toBe('word-count :ID: somebody-else');
    expect(appendJournalEntry('', blank as JournalEntryDraft, WEEKLY)).not.toContain('PROPOSED_BY');
  });

  it('keeps the proposer through an edit, and through a re-write', () => {
    const text = appendJournalEntry(
      '',
      draftOf('把昨天那篇也读一遍', { proposedBy: 'word-count' }),
      WEEKLY,
    );

    const [entry] = readJournalEntries(
      updateJournalEntry(text, 'entry-1', '改过的稿', at(2026, 9, 7, 10, 30)),
    );

    expect(entry?.content).toBe('改过的稿');
    // Editing your own words does not make the suggestion yours to answer for.
    expect(entry?.proposedBy).toBe('word-count');
  });

  it('keeps a planning line written between the headline and the drawer', () => {
    /*
     * Org reads a planning line from the line directly after the headline, so it
     * lives above the drawer and below the title — outside the entry's content.
     * Reading it as content would put a date in the entry's label, and ignoring
     * it, as this used to, deleted it on the next write.
     */
    /*
     * The timestamps come from a **local** moment (`at`), not from a literal
     * `…Z`: the headline's `09:15` is stripped only when it matches the entry's
     * own `:CREATED:` time *in the reader's timezone*, so a fixture written in
     * UTC encodes whatever offset the machine happens to have.
     */
    const created = at(2026, 9, 7, 9, 15);
    const text = [
      '#+TITLE: 2026-09-07',
      '',
      '* 2026-09-07 Monday',
      '** 09:15 交报告',
      '  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>',
      '  :PROPERTIES:',
      '  :ID: entry-1',
      `  :CREATED: ${created}`,
      `  :UPDATED: ${created}`,
      '  :END:',
      '  - [ ] 收齐数字',
      '',
    ].join('\n');

    const [entry] = readJournalEntries(text);
    expect(entry?.planning).toBe('SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>');
    expect(entry?.content).toBe('交报告\n- [ ] 收齐数字');

    // An ordinary edit leaves it exactly where it was.
    const edited = updateJournalEntry(text, 'entry-1', '交报告\n- [x] 收齐数字', at(2026, 9, 8));
    expect(edited).toContain('  SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>');
    expect(edited.indexOf('DEADLINE')).toBeLessThan(edited.indexOf(':PROPERTIES:'));
    const [after] = readJournalEntries(edited);
    expect(after?.planning).toBe('SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>');
    expect(after?.content).toBe('交报告\n- [x] 收齐数字');
  });

  it('writes and clears the planning line without touching the content', () => {
    const text = appendJournalEntry('', draftOf('交报告\n- [ ] 收齐数字'), WEEKLY);

    const dated = setJournalEntryPlanning(
      text,
      'entry-1',
      'DEADLINE: <2026-09-21 Mon>',
      at(2026, 9, 8),
    );

    expect(dated).toContain('  DEADLINE: <2026-09-21 Mon>');
    // Above the drawer, where Org will read it.
    expect(dated.indexOf('DEADLINE')).toBeLessThan(dated.indexOf(':PROPERTIES:'));
    const [entry] = readJournalEntries(dated);
    expect(entry?.content).toBe('交报告\n- [ ] 收齐数字');

    const cleared = setJournalEntryPlanning(dated, 'entry-1', null, at(2026, 9, 9));
    expect(cleared).not.toContain('DEADLINE');
    expect(readJournalEntries(cleared)[0]?.content).toBe('交报告\n- [ ] 收齐数字');
  });
});
