import { describe, expect, it } from 'vitest';
import { drawnEndOf, hiddenRangesOf, readValueSpans } from './values.ts';
import { tokenizeHeadlineFragment } from './inline.ts';
import { DEFAULT_TODO_KEYWORDS } from './keywords.ts';

describe('readValueSpans', () => {
  it('reads a keyword as the value it is, with nothing to leave out', () => {
    const spans = readValueSpans('* TODO Write the report');
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ kind: 'todo', text: 'TODO', hidden: [] });
    expect('* TODO Write the report'.slice(spans[0]!.start, spans[0]!.end)).toBe('TODO');
  });

  it('only reads a word as a state when the document declares it', () => {
    const declared = { open: ['NEXT'], done: ['FINISHED'] };
    const spans = readValueSpans('* NEXT Ship it', declared);
    expect(spans.map((span) => span.text)).toEqual(['NEXT']);
    // The defaults are not this document's vocabulary, so `NEXT` is a word.
    expect(readValueSpans('* NEXT Ship it', DEFAULT_TODO_KEYWORDS)).toHaveLength(0);
  });

  it('drops the brackets around a priority cookie', () => {
    const line = '* TODO [#A] Ship it';
    const span = readValueSpans(line).find((candidate) => candidate.kind === 'priority');
    expect(span).toMatchObject({ kind: 'priority', text: '#A' });
    expect(span!.hidden.map((range) => line.slice(range.start, range.end))).toEqual(['[', ']']);
  });

  it('reads a headline tag list as one value per tag', () => {
    const line = '* 读书 :方法:技术:';
    const spans = readValueSpans(line);
    expect(spans.map((span) => span.text)).toEqual(['方法', '技术']);
    expect(spans.map((span) => span.kind)).toEqual(['tag', 'tag']);
    // The colon before each name, and the one that closes the list.
    expect(
      spans.flatMap((span) => span.hidden.map((range) => line.slice(range.start, range.end))),
    ).toEqual([':', ':', ':']);
  });

  it('leaves a hashtag as it was typed, because there is nothing around it', () => {
    const line = '- 给家里打电话 #家庭';
    const [span] = readValueSpans(line);
    expect(span).toMatchObject({ kind: 'tag', text: '#家庭', hidden: [] });
  });

  it('reads an active stamp and can say the whole moment', () => {
    const line = '开会 <2026-09-21 Mon> 别忘了';
    const [span] = readValueSpans(line);
    expect(span!.kind).toBe('timestamp');
    expect(span!.stamp).toMatchObject({ day: '2026-09-21', startMinutes: null });
    expect(span!.hidden.map((range) => line.slice(range.start, range.end))).toEqual([
      '<2026-09-21 Mon>',
    ]);
  });

  it('reads an inactive stamp with a clock', () => {
    const line = '写了 [2026-09-21 Mon 09:12] 这一行';
    const [span] = readValueSpans(line);
    expect(span!.kind).toBe('timestamp');
    expect(span!.stamp).toMatchObject({ day: '2026-09-21', startMinutes: 9 * 60 + 12 });
  });

  it('keeps the spelling of a moment that says more than the moment', () => {
    // A repeater has nowhere to go in a spoken form, and dropping it would be a
    // surface deciding which of the author's facts to keep.
    const line = '跑步 <2026-09-21 Mon +1w>';
    const [span] = readValueSpans(line);
    expect(span!.kind).toBe('timestamp');
    expect(span!.stamp).toBeNull();
    expect(span!.hidden).toEqual([]);
  });

  it('reads both halves of a range as their own values', () => {
    const line = '出差 <2026-09-21 Mon>--<2026-09-23 Wed>';
    expect(readValueSpans(line).map((span) => span.stamp?.day)).toEqual([
      '2026-09-21',
      '2026-09-23',
    ]);
  });

  it('says nothing about prose that only looks like syntax', () => {
    expect(readValueSpans('the [2026] report')).toEqual([]);
    expect(readValueSpans('see [#A] in the text')).toEqual([]);
  });
});

describe('drawnEndOf', () => {
  it('ends a tag run past the colon that closed it', () => {
    const line = '* 读书 :方法:技术:';
    const last = readValueSpans(line).at(-1)!;
    expect(last.end).toBe(line.length - 1);
    expect(drawnEndOf(last)).toBe(line.length);
  });

  it('ends where the token ended when nothing follows it', () => {
    const line = '开会 <2026-09-21 Mon>';
    const [span] = readValueSpans(line);
    expect(drawnEndOf(span!)).toBe(line.length);
  });
});

describe('readValueSpans with headline-fragment tokens', () => {
  it('owns the closing colon of a native tag list without a headline star', () => {
    const line = '和客户对了一遍需求 #会议 :待跟进:';
    const tokens = tokenizeHeadlineFragment(line);
    const tags = readValueSpans(line, undefined, { tokens }).filter(
      (span) => span.kind === 'tag',
    );

    expect(tags.map((span) => span.text)).toEqual(['#会议', '待跟进']);
    expect(drawnEndOf(tags[1]!)).toBe(line.length);
  });
});

describe('hiddenRangesOf', () => {
  it('hands the punctuation back in ascending order', () => {
    const line = '* TODO [#A] Ship it';
    const priority = readValueSpans(line).find((span) => span.kind === 'priority')!;
    const ranges = hiddenRangesOf(priority);
    expect(ranges).toEqual([...ranges].sort((a, b) => a.start - b.start));
  });
});
