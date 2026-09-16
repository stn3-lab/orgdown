import { describe, expect, it } from 'vitest';
import { parseSuggestedTags } from './parse-suggested-tags';

describe('parseSuggestedTags', () => {
  it('reads a plain array', () => {
    expect(parseSuggestedTags('["工作","阅读"]')).toEqual(['工作', '阅读']);
  });

  it('reads through a code fence', () => {
    expect(parseSuggestedTags('```json\n["工作"]\n```')).toEqual(['工作']);
  });

  it('reads through a sentence around it', () => {
    expect(parseSuggestedTags('好的，我建议：["工作","项目"] 希望有帮助。')).toEqual(['工作', '项目']);
  });

  it('skips a bracketed fragment that is not the array', () => {
    // Prose often contains brackets, and `[1]` parses as JSON too.
    expect(parseSuggestedTags('见 [1] 以及 ["工作"]')).toEqual(['工作']);
  });

  it('accepts an empty array as a real answer', () => {
    // "This does not need a tag" is a decision, not a failure.
    expect(parseSuggestedTags('[]')).toEqual([]);
  });

  it('normalises what an agent might add', () => {
    expect(parseSuggestedTags('["#工作", " 阅读 ", "两个 词"]')).toEqual(['工作', '阅读', '两个-词']);
  });

  it('drops duplicates and the parts that are not strings', () => {
    expect(parseSuggestedTags('["工作","工作"]')).toEqual(['工作']);
  });

  it('rejects a list that is clearly not a tag list', () => {
    expect(parseSuggestedTags('["工作",3]')).toEqual([]);
  });

  it('accepts a tag list nested in an object', () => {
    // Suggestions are opt-in, so a wrong one costs a click while discarding a
    // usable answer costs the whole run.
    expect(parseSuggestedTags('{"tags":["工作"]}')).toEqual(['工作']);
  });

  it('caps the number of suggestions', () => {
    expect(parseSuggestedTags('["a","b","c","d","e","f"]', 3)).toEqual(['a', 'b', 'c']);
  });

  it('returns nothing rather than guessing', () => {
    expect(parseSuggestedTags('抱歉，我无法完成。')).toEqual([]);
  });
});
