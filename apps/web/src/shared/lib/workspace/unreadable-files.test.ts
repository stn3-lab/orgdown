import { describe, expect, it } from 'vitest';
import { unreadableSentence } from './unreadable-files';

describe('unreadableSentence', () => {
  it('says nothing when there is nothing to say', () => {
    expect(unreadableSentence('journal', [])).toBeNull();
    expect(unreadableSentence('note', [])).toBeNull();
  });

  it('names the files and what the view does read', () => {
    expect(unreadableSentence('journal', ['journal/2026/scratch.org'])).toBe(
      '日记目录里还有 1 个文件这里读不了：journal/2026/scratch.org。' +
        '时间线读的是按日期命名的日记文件（journal/<年份>/<日期>.org），这些文件没有被读过、也没有被改过。',
    );
    expect(unreadableSentence('note', ['notes/草稿.md'])).toContain(
      '笔记目录里还有 1 个文件这里读不了：notes/草稿.md。笔记是 notes/<名字>.org',
    );
  });

  it('counts instead of listing once the list is long', () => {
    // A sentence that lists twenty paths is a wall nobody reads; the count is
    // the fact, the names are the way to find them.
    const sentence = unreadableSentence('note', [
      'notes/a.md',
      'notes/b.md',
      'notes/c.md',
      'notes/d.md',
    ]);

    expect(sentence).toContain('还有 4 个文件这里读不了：notes/a.md、notes/b.md、notes/c.md，另外还有 1 个。');
  });
});
