import { describe, expect, it } from 'vitest';
import { readValueSpans } from '@orgdown/orgdown-core';
import { spokenStamp } from './spoken-stamp';

const stampOf = (line: string) => {
  const span = readValueSpans(line).find((candidate) => candidate.kind === 'timestamp');
  if (span?.stamp == null) {
    throw new Error(`no speakable stamp in ${line}`);
  }
  return span.stamp;
};

describe('spokenStamp', () => {
  it('says the whole day, weekday and all', () => {
    // 2026-09-21 was a Monday, and the file says `Mon` too.
    expect(spokenStamp(stampOf('开会 <2026-09-21 Mon>'))).toBe('2026年9月21日 周一');
  });

  it('says the clock when the stamp names one', () => {
    expect(spokenStamp(stampOf('写了 [2026-09-21 Mon 09:12] 这一行'))).toBe(
      '2026年9月21日 周一 09:12',
    );
  });

  it('says a range as a range', () => {
    expect(spokenStamp(stampOf('面试 <2026-09-21 Mon 09:30-10:30>'))).toBe(
      '2026年9月21日 周一 09:30–10:30',
    );
  });

  it('keeps the year, because the reader may not be there yet', () => {
    expect(spokenStamp(stampOf('毕业 [2019-06-30 Sun]'))).toBe('2019年6月30日 周日');
  });
});
