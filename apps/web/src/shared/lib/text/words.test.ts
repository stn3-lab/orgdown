import { describe, expect, it } from 'vitest';
import { MAX_WORD_LENGTH, proseOf, wordsIn } from './words';

describe('wordsIn', () => {
  it('keeps whole words apart, and drops the fillers as words', () => {
    // The rule that makes this a tokenizer rather than a filter: `interval`
    // must not lose its `in` to the stop word of the same spelling.
    expect(wordsIn('What did I write about interval repetition?')).toEqual([
      'write',
      'interval',
      'repetition',
    ]);
  });

  it('keeps the run and its two-character pieces', () => {
    // A language without spaces writes its fillers inside the word, so the run
    // is offered first and then cut into the pieces a reader would recognise.
    expect(wordsIn('间隔重复')).toEqual(['间隔重复', '间隔', '重复']);
    expect(wordsIn('复盘怎么安排？')).toEqual(['复盘安排', '复盘', '安排']);
  });

  it('treats punctuation, markup and tags as separators', () => {
    expect(wordsIn('#读书//技术，以及 (笔记)')).toEqual(['读书', '技术', '以及', '笔记']);
    expect(wordsIn('*bold* =code=')).toEqual(['bold', 'code']);
  });

  it('says nothing about text that is only punctuation or filler', () => {
    expect(wordsIn('这是什么？')).toEqual([]);
    expect(wordsIn('—— ,, 「」')).toEqual([]);
    expect(wordsIn('   ')).toEqual([]);
  });

  it('refuses single characters, bare numbers and runs too long to be a word', () => {
    expect(wordsIn('复盘 的 计划 里 与 目标')).toEqual(['复盘', '计划', '目标']);
    expect(wordsIn('2026 09 07 复盘')).toEqual(['复盘']);
    expect(wordsIn('间隔重复比临时抱佛脚省时间吗')).not.toContain('间隔重复比临时抱佛脚省时间');
    expect(wordsIn('a'.repeat(MAX_WORD_LENGTH + 1))).toEqual([]);
  });

  it('keeps each word once, in the order it first appears', () => {
    expect(wordsIn('复盘 计划 复盘 目标 计划')).toEqual(['复盘', '计划', '目标']);
  });
});

describe('proseOf', () => {
  it('keeps the label of a link and drops its target', () => {
    // The bug this exists for: a link's target is an address, and counting it
    // would make every note a reference points at look like a theme.
    expect(proseOf('见 [[orgdown://note/间隔重复][间隔重复]] 那一篇。')).toBe(
      '见 间隔重复 那一篇。',
    );
    // A line that was nothing but a link says nothing: the target is an address
    // and there is no label to keep.
    expect(wordsIn(proseOf('见 [[orgdown://note/间隔重复]]。'))).toEqual([]);
  });

  it('drops the four words every entry shares', () => {
    const entry = [
      '#+TITLE: 2026-09-07',
      '',
      '** 09:15 买燕麦奶',
      '  :PROPERTIES:',
      '  :ID: abc',
      '  :END:',
      '  SCHEDULED: <2026-09-08 Tue>',
      '  prose',
    ].join('\n');

    // The heading's text is the writing; its drawer, its keyword line and its
    // planning line are not.
    expect(wordsIn(proseOf(entry))).toEqual(['买燕麦奶', '买燕', '麦奶', 'prose']);
  });

  it('drops timestamps and bare addresses', () => {
    expect(proseOf('11:00-12:00 standup <2026-09-14 Mon 11:00-12:00>')).not.toContain('Mon');
    expect(wordsIn(proseOf('见 https://example.com/docs 那篇'))).toEqual(['那篇']);
  });
});
