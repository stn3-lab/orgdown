import { describe, expect, it } from 'vitest';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import { contentGapsFor, MAX_GAPS, MIN_SIBLINGS } from './content-gaps';

/** One note, with its own body and tags. */
const note = (id: string, body: string, tags: readonly string[] = ['工作']): DocumentMaterial => ({
  kind: 'note',
  id,
  key: `note:${id}`,
  title: id,
  snippet: body.split('\n')[0] ?? '',
  day: '2026-09-15',
  text: body,
  tags: [...tags],
  references: [],
  backlinks: 0,
  openTasks: 0,
});

describe('what a note is missing', () => {
  it('finds a section the note’s siblings share, with what they wrote under it', () => {
    const target = note('新方案', '* 目标\n\n* 方法\n');
    const first = note('上次的方案', '* 目标\n\n* 检查清单\n- 谁来验收\n');
    const second = note('另一版方案', '* 方法\n\n* 检查清单\n- 什么时候回看\n');

    const [gap] = contentGapsFor(target, [target, first, second]);

    expect(gap?.title).toBe('检查清单');
    expect(gap?.evidence.map((entry) => entry.document.key)).toEqual([
      'note:上次的方案',
      'note:另一版方案',
    ]);
    // The heading itself is not evidence of what the section is for.
    expect(gap?.evidence[0]?.lines).toEqual(['- 谁来验收']);
  });

  it('wants more than one sibling to have it', () => {
    const target = note('新方案', '* 目标\n');
    const one = note('只有这一篇有', '* 目标\n\n* 检查清单\n- x\n');

    expect(MIN_SIBLINGS).toBe(2);
    expect(contentGapsFor(target, [target, one])).toEqual([]);
  });

  it('says nothing about a section the note already has', () => {
    const target = note('新方案', '* 检查清单\n- 自己写了一条\n');
    const first = note('旧的', '* 检查清单\n- a\n');
    const second = note('更旧的', '* 检查清单\n- b\n');

    expect(contentGapsFor(target, [target, first, second])).toEqual([]);
  });

  it('compares only with documents the user grouped together', () => {
    // The subject is the user's own tag: a document about something else that
    // happens to have a section this note lacks is not a gap in *this* note.
    const target = note('新方案', '* 目标\n', ['工作']);
    const unrelated = note('读书笔记', '* 摘抄\n', ['读书']);
    const unrelatedToo = note('另一篇读书', '* 感想\n', ['读书']);

    expect(contentGapsFor(target, [target, unrelated, unrelatedToo])).toEqual([]);
  });

  it('has nothing to compare with when the note carries no tag', () => {
    const target = note('随手写的', '* 一句话\n', []);
    const other = note('别的', '* 检查清单\n', ['工作']);

    expect(contentGapsFor(target, [target, other])).toEqual([]);
  });

  it('puts the section the most siblings share first, and stops at the cap', () => {
    const target = note('新方案', '* 目标\n');
    const many = Array.from({ length: MAX_GAPS + 3 }, (_, index) =>
      note(
        `旧 ${index}`,
        [
          '* 常见的节',
          '- y',
          // Only the first two have this one, so the order has something to say.
          ...(index < 2 ? ['* 少见的节', '- x'] : []),
          `* 第 ${index} 节`,
          '- z',
        ].join('\n'),
      ),
    );

    const gaps = contentGapsFor(target, [target, ...many]);

    expect(gaps.length).toBeLessThanOrEqual(MAX_GAPS);
    expect(gaps[0]?.title).toBe('常见的节');
    expect(gaps[0]?.evidence.length).toBeGreaterThan(gaps[1]?.evidence.length ?? 0);
  });
});
