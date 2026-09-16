import { describe, expect, it } from 'vitest';
import { querySuggestionFrom } from './parse-query-suggestion';

describe('querySuggestionFrom', () => {
  it('keeps a sentence turned into filters', () => {
    expect(querySuggestionFrom('tag:读书 after:2026-09-08')).toBe('tag:读书 after:2026-09-08');
  });

  it('takes the first line and strips the wrapping a model likes to add', () => {
    expect(querySuggestionFrom('```\ntag:读书\n```')).toBe('tag:读书');
    expect(querySuggestionFrom('- tag:读书\n\n说明')).toBe('- tag:读书');
  });

  it('refuses an answer that is not a search at all', () => {
    expect(querySuggestionFrom('无法')).toBeNull();
    expect(querySuggestionFrom('无法，这是在问天气。')).toBeNull();
    expect(querySuggestionFrom('')).toBeNull();
    expect(querySuggestionFrom('   \n  ')).toBeNull();
  });

  it('refuses words that are not a query the application understands', () => {
    // No filter at all is a phrase, and a phrase is what the reader already has.
    expect(querySuggestionFrom('关于读书的记录')).toBeNull();
  });

  it('refuses a filter whose value the field does not accept', () => {
    /*
     * `todo:whatever` would run and match nothing, which reads as "no results"
     * rather than as "we did not understand you".
     */
    expect(querySuggestionFrom('todo:whatever')).toBeNull();
    expect(querySuggestionFrom('due:soon')).toBeNull();
  });

  it('refuses a date filter that is not a date', () => {
    expect(querySuggestionFrom('after:上周')).toBeNull();
    expect(querySuggestionFrom('after:2026-09-08')).toBe('after:2026-09-08');
  });

  it('keeps a query that mixes filters with the reader own words', () => {
    expect(querySuggestionFrom('tag:读书 间隔重复')).toBe('tag:读书 间隔重复');
  });
});
