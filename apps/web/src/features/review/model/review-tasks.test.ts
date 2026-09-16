import { describe, expect, it } from 'vitest';
import { taskCandidates } from './review-tasks';

/** An answer in the shape the review prompt asks for. */
const answer = [
  '## 做了什么',
  '- 和产品确认了排期 [1]（9月14日）',
  '- 写了周报 [2]（9月15日）',
  '',
  '## 还没做完',
  '- 把排期写进模板 [1]（9月14日）',
  '- （无）',
  '',
  '## 值得接上的线头',
  '- 间隔重复的安排还没试一周 [2]（9月15日）',
].join('\n');

describe('taskCandidates', () => {
  it('takes the two sections that are about work, in order', () => {
    expect(taskCandidates(answer)).toEqual([
      '把排期写进模板',
      '间隔重复的安排还没试一周',
    ]);
  });

  it('leaves out what already happened', () => {
    // 「做了什么」 is history: turning it into tasks would be inventing work.
    expect(taskCandidates(answer).some((line) => line.includes('确认了排期'))).toBe(false);
  });

  it('drops the citations, which point at a list the new entry will not have', () => {
    expect(taskCandidates('## 还没做完\n- 发邮件 [3]（9月14日）')).toEqual(['发邮件']);
  });

  it('reads a heading however it was spelled', () => {
    // The agent is asked for the plain heading and usually answers that way; a
    // parser that only knew one spelling would silently offer nothing.
    expect(taskCandidates('**还没做完**\n- 一件事')).toEqual(['一件事']);
    expect(taskCandidates('还没做完：\n- 一件事')).toEqual(['一件事']);
  });

  it('offers nothing when there is nothing to do', () => {
    expect(taskCandidates('## 做了什么\n- 忙了一天')).toEqual([]);
    expect(taskCandidates('## 还没做完\n- （无）\n- (无)')).toEqual([]);
    expect(taskCandidates('')).toEqual([]);
  });

  it('does not offer the same line twice', () => {
    expect(taskCandidates('## 还没做完\n- 发邮件\n\n## 值得接上的线头\n- 发邮件')).toEqual([
      '发邮件',
    ]);
  });
});
