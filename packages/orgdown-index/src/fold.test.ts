import { describe, expect, it } from 'vitest';
import { findFolded, foldForMatch } from './fold.ts';

describe('the form text is compared in', () => {
  it('folds case, width and whitespace', () => {
    // Case, because a query is typed rather than copied.
    expect(foldForMatch('Reading Notes')).toBe('readingnotes');
    // Whitespace, because an IME inserts it and a wrapped line adds more.
    expect(foldForMatch('间隔 重复\n一天')).toBe('间隔重复一天');
    // Full-width forms, which NFKC maps onto their ordinary ones.
    expect(foldForMatch('尺度：一天')).toBe('尺度:一天');
    expect(foldForMatch('ＧＰＴ')).toBe('gpt');
    expect(foldForMatch('１２３')).toBe('123');
  });

  it('leaves text that is already the same alone', () => {
    expect(foldForMatch('间隔重复')).toBe('间隔重复');
    expect(foldForMatch('')).toBe('');
  });
});

describe('where a folded match is in the original text', () => {
  it('answers in the haystack’s own coordinates', () => {
    /*
     * Positions are what a snippet and a highlight are cut from, so they have to
     * be the reader's text — the folded form is a comparison and nothing else
     * (`ADR-0171`).
     */
    const text = '前言 三个时间尺度：一天';
    const hit = findFolded(text, foldForMatch('尺度: 一天'));

    expect(hit).toEqual({ start: text.indexOf('尺度'), end: text.length });
    expect(text.slice(hit?.start ?? 0, hit?.end ?? 0)).toBe('尺度：一天');
  });

  it('includes a character that folded into several', () => {
    // `ﬁ` is one character and two folded ones, and half a character is not a
    // highlight.
    const text = 'a ﬁle';
    const hit = findFolded(text, foldForMatch('file'));

    expect(text.slice(hit?.start ?? 0, hit?.end ?? 0)).toBe('ﬁle');
  });

  it('spans a line break when the words are written apart', () => {
    const text = '间隔\n重复';
    const hit = findFolded(text, foldForMatch('间隔 重复'));

    expect(hit).toEqual({ start: 0, end: text.length });
  });

  it('is nothing when the needle is not there, or is empty', () => {
    expect(findFolded('间隔重复', foldForMatch('死记硬背'))).toBeNull();
    expect(findFolded('间隔重复', '')).toBeNull();
  });
});
