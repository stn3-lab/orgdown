import { describe, expect, it } from 'vitest';
import { findMentions, linkMentionIn, type MentionDocument } from './mentions';

/** A document fixture. */
const documentOf = (
  id: string,
  text: string,
  kind: 'journal' | 'note' = 'journal',
): MentionDocument => ({ id, kind, label: id, text });

describe('findMentions', () => {
  it('reports the documents that talk about a phrase, and where', () => {
    const mentions = findMentions(
      [
        documentOf('journal:a', 'nothing to see'),
        documentOf('journal:b', '昨天想清楚了一件事\n间隔重复比临时抱佛脚更有效'),
        documentOf('note:reading', 'about 间隔重复 in general', 'note'),
      ],
      '间隔重复',
    );

    expect(mentions).toEqual([
      {
        id: 'journal:b',
        kind: 'journal',
        label: 'journal:b',
        lineIndex: 1,
        start: 0,
        end: 4,
        line: '间隔重复比临时抱佛脚更有效',
      },
      {
        id: 'note:reading',
        kind: 'note',
        label: 'note:reading',
        lineIndex: 0,
        start: 6,
        end: 10,
        line: 'about 间隔重复 in general',
      },
    ]);
  });

  it('counts a document once, at its first mention', () => {
    const mentions = findMentions(
      [documentOf('journal:a', '间隔重复一次\n间隔重复两次\n间隔重复三次')],
      '间隔重复',
    );

    expect(mentions).toHaveLength(1);
    expect(mentions[0]?.lineIndex).toBe(0);
  });

  it('leaves out a phrase that is already a link', () => {
    // The link graph has that one; this list is for the ones nobody linked yet.
    expect(
      findMentions(
        [documentOf('journal:a', 'see [[orgdown://note/reading][Reading notes]]')],
        'Reading notes',
      ),
    ).toEqual([]);
  });

  it('ignores a phrase too short to mean anything', () => {
    // A one-character title matches everywhere, which is noise rather than
    // discovery.
    expect(findMentions([documentOf('journal:a', '茶很好')], '茶')).toEqual([]);
    expect(findMentions([documentOf('journal:a', 'a note')], ' ')).toEqual([]);
  });

  it('has nothing to report for an empty workspace', () => {
    expect(findMentions([], '间隔重复')).toEqual([]);
  });
});

describe('linkMentionIn', () => {
  const mention = {
    id: 'a',
    kind: 'journal',
    label: 'a',
    lineIndex: 1,
    start: 4,
    end: 8,
    line: 'see 间隔重复 here',
  } as const;

  it('wraps the mention in the text it was found in', () => {
    const content = ['first', 'see 间隔重复 here'].join('\n');

    expect(linkMentionIn(content, mention, 'orgdown://note/srs')).toBe(
      ['first', 'see [[orgdown://note/srs][间隔重复]] here'].join('\n'),
    );
  });

  it('refuses when the text has moved on', () => {
    // A range from a stale snapshot must not rewrite whatever is there now.
    const edited = ['first', 'see 别的东西 here'].join('\n');

    expect(linkMentionIn(edited, mention, 'orgdown://note/srs')).toBeNull();
    expect(linkMentionIn('first', mention, 'orgdown://note/srs')).toBeNull();
  });
});
