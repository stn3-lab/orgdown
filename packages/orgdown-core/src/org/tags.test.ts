import { describe, expect, it } from 'vitest';
import {
  extractTagTokens,
  extractTags,
  MAX_TAG_NAME_LENGTH,
  normaliseTag,
  renameTagsIn,
  tagNameFrom,
} from './tags.ts';

describe('extractTags', () => {
  it('reads Org trailing tags from a headline', () => {
    expect(extractTags('* Weekly review :work:review:')).toEqual(['review', 'work']);
  });

  it('reads a tag list written in Chinese', () => {
    /*
     * A tag is a word before it is a token: an ASCII-only pattern would leave
     * `:读书:技术:` sitting in the heading's title, invisible to every view that
     * filters by tag.
     */
    expect(extractTags('* 这周读了什么 :读书:技术:')).toEqual(['技术', '读书']);
  });

  it('keeps a namespace in one tag', () => {
    // `/` is the only hierarchy Org's own syntax offers, in either spelling.
    expect(extractTags('* Notes :work/project:')).toEqual(['work/project']);
    expect(extractTags('读完了 #读书/技术')).toEqual(['读书/技术']);
  });

  it('reads hashtags anywhere in the text', () => {
    expect(extractTags('买燕麦奶 #购物\n顺手 #家务')).toEqual(['家务', '购物']);
  });

  it('ignores a fragment in a URL', () => {
    expect(extractTags('see https://example.com/page#anchor')).toEqual([]);
  });

  it('ignores file keywords', () => {
    expect(extractTags('#+TITLE: Inbox\n#+ORGDOWN_VERSION: 1')).toEqual([]);
  });

  it('deduplicates across lines', () => {
    expect(extractTags('#work\n开会 #work')).toEqual(['work']);
  });

  it('returns nothing for plain prose', () => {
    expect(extractTags('今天读了关于间隔重复的一篇文章。')).toEqual([]);
  });
});

describe('normaliseTag', () => {
  it('strips the spelling characters', () => {
    expect(normaliseTag('#work')).toBe('work');
    expect(normaliseTag(':work:')).toBe('work');
    expect(normaliseTag('work')).toBe('work');
  });
});

describe('tagNameFrom', () => {
  it('takes the spelling off and leaves the word', () => {
    expect(tagNameFrom('#间隔重复')).toBe('间隔重复');
    expect(tagNameFrom(':work:')).toBe('work');
    expect(tagNameFrom('  项目A  ')).toBe('项目A');
  });

  it('turns the space a tag cannot contain into a dash', () => {
    // An agent that suggests a phrase and a user who types one with a space in
    // it end up with the same tag.
    expect(tagNameFrom('间隔 重复')).toBe('间隔-重复');
    expect(tagNameFrom('#interval  repetition')).toBe('interval-repetition');
  });

  it('refuses punctuation, and cuts what is too long to be a tag', () => {
    expect(tagNameFrom('#')).toBe('');
    expect(tagNameFrom('::')).toBe('');
    expect(tagNameFrom('  ')).toBe('');
    const long = '间隔重复与记忆曲线设计模式研究笔记与方法论整理'.repeat(2);
    expect(tagNameFrom(long)).toHaveLength(MAX_TAG_NAME_LENGTH);
  });
});

describe('extractTagTokens', () => {
  it('reports the spelling that was actually used', () => {
    // The trailing colon closes the tag list; the tag itself is `:work`.
    expect(extractTagTokens('* Meeting :work:')).toEqual([{ name: 'work', token: ':work' }]);
    expect(extractTagTokens('买燕麦奶 #购物')).toEqual([{ name: '购物', token: '#购物' }]);
  });

  it('keeps the first spelling when a block uses both', () => {
    // Retrieval has to search for one of them, so the order in the text decides.
    expect(extractTagTokens('#work\n:work:')).toEqual([{ name: 'work', token: '#work' }]);
  });

  it('returns nothing for prose', () => {
    expect(extractTagTokens('no tags here')).toEqual([]);
  });
});

describe('renameTagsIn', () => {
  it('renames the tag in both spellings', () => {
    expect(renameTagsIn('* Meeting :work:', 'work', 'office')).toBe('* Meeting :office:');
    expect(renameTagsIn('买燕麦奶 #购物', '购物', '日用品')).toBe('买燕麦奶 #日用品');
  });

  it('renames everything under a namespace, and nothing beside it', () => {
    const text = ['#工作', '#工作/项目A', '#工作笔记', '没有标签'].join('\n');

    /*
     * `工作` is a namespace, so its children follow it; `工作笔记` is a
     * neighbour in spelling, not in the namespace, and stays as it was.
     */
    expect(renameTagsIn(text, '工作', '职业')).toBe(
      ['#职业', '#职业/项目A', '#工作笔记', '没有标签'].join('\n'),
    );
  });

  it('matches without regard to case, and writes what it was given', () => {
    expect(renameTagsIn('#Work today', 'work', 'Office')).toBe('#Office today');
  });

  it('leaves every other character alone', () => {
    const line = '  今天聊了 #工作  的事，见 [[orgdown://note/x][笔记]]';

    expect(renameTagsIn(line, '工作', '职业')).toBe(
      '  今天聊了 #职业  的事，见 [[orgdown://note/x][笔记]]',
    );
  });

  it('does not cascade when the new name contains the old one', () => {
    // Rebuilding by position, not by search-and-replace: `工作` → `工作/新`
    // must not find the name it just wrote.
    expect(renameTagsIn('#工作 #工作/项目A', '工作', '工作/新')).toBe(
      '#工作/新 #工作/新/项目A',
    );
  });

  it('changes nothing when there is nothing to change', () => {
    const text = '#其他\nprose';

    expect(renameTagsIn(text, '工作', '职业')).toBe(text);
    expect(renameTagsIn(text, '', '职业')).toBe(text);
    expect(renameTagsIn(text, '其他', '   ')).toBe(text);
  });
});
