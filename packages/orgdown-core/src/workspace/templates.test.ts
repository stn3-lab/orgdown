import { describe, expect, it } from 'vitest';
import {
  expandTemplate,
  readTemplateBlanks,
  TEMPLATE_DIRECTORY,
  templateNameFromPath,
  templateNameOf,
  templatePath,
} from './templates.ts';

describe('template names and paths', () => {
  it('puts a template where the picker reads it', () => {
    expect(templatePath('每周复盘')).toBe('.orgdown/templates/每周复盘.org');
    expect(TEMPLATE_DIRECTORY).toBe('.orgdown/templates');
  });

  it('turns a path separator into part of the name rather than a directory', () => {
    // A name becomes a file name, so it may not be a path.
    expect(templateNameOf('每周/复盘')).toBe('每周-复盘');
    expect(templatePath('a\\b')).toBe('.orgdown/templates/a-b.org');
  });

  it('refuses a name with nothing in it', () => {
    expect(templatePath('   ')).toBeNull();
    expect(templatePath('..')).toBeNull();
    expect(templateNameOf('')).toBe('');
  });

  it('reads a name back out of its path', () => {
    expect(templateNameFromPath('.orgdown/templates/每周复盘.org')).toBe('每周复盘');
    expect(templateNameFromPath('.orgdown/templates/Weekly.ORG')).toBe('Weekly');
  });

  it('ignores everything that is not a template', () => {
    expect(templateNameFromPath('.orgdown/config.json')).toBeNull();
    expect(templateNameFromPath('notes/reading.org')).toBeNull();
    // Nested files are the user's business, not the picker's.
    expect(templateNameFromPath('.orgdown/templates/archive/old.org')).toBeNull();
  });
});

describe('expandTemplate', () => {
  it('writes the day a template is used, not the day it was written', () => {
    const template = '* 每周复盘 %<%Y-%m-%d>\n- [ ] 三件事';
    const at = new Date(2026, 8, 14, 9, 15, 30);

    expect(expandTemplate(template, { now: at })).toBe(
      '* 每周复盘 2026-09-14\n- [ ] 三件事',
    );
  });

  it('expands the codes a journal actually uses', () => {
    const at = new Date(2026, 8, 14, 9, 5, 7);

    expect(expandTemplate('%<%Y/%m/%d %H:%M:%S>', { now: at })).toBe('2026/09/14 09:05:07');
    expect(expandTemplate('%<%A %a %B %b %j %u>', { now: at })).toBe(
      'Monday Mon September Sep 257 1',
    );
  });

  it('knows which ISO week it is', () => {
    // The first week of a year is the one with the Thursday in it, which is the
    // rule the journal's weekly files follow.
    expect(expandTemplate('%<%V>', { now: new Date(2026, 0, 1) })).toBe('01');
    expect(expandTemplate('%<%V>', { now: new Date(2026, 8, 14) })).toBe('38');
    expect(expandTemplate('%<%V>', { now: new Date(2027, 0, 1) })).toBe('53');
  });

  it('leaves a placeholder it does not understand exactly as it was', () => {
    // A template that talks about percentages must survive being used.
    expect(expandTemplate('%<不是代码>')).toBe('%<不是代码>');
    expect(expandTemplate('%<x> 完成')).toBe('%<x> 完成');
    // A percent sign outside a placeholder is prose, not a code: a file full of
    // Chinese or English writing is full of them.
    expect(expandTemplate('完成了 90% 的任务')).toBe('完成了 90% 的任务');
    // Inside one, `%%` is how a template writes a literal percent.
    expect(expandTemplate('%<%Y%%>', { now: new Date(2026, 8, 14) })).toBe('2026%');
  });

  it('expands several placeholders, and one with a mix', () => {
    const at = new Date(2026, 8, 14, 9, 15);

    expect(expandTemplate('%<%Y> 与 %<%m> 月，%<x %Y>', { now: at })).toBe(
      '2026 与 09 月，x 2026',
    );
  });

  it('leaves text with no placeholder alone', () => {
    expect(expandTemplate('* 随便写的\n- [ ] 一件小事')).toBe('* 随便写的\n- [ ] 一件小事');
  });
});

/*
 * A template can ask for its blanks (`ADR-0195`).
 *
 * Every rule here was measured against Emacs 31.1 (Org 9.8.7) by running
 * `org-capture-fill-template` with the reader stubbed: `%^{名字}` asks once per
 * occurrence, and `%^{选项|甲|乙}` calls the reader with `def` `"甲"` and
 * `collection` `("乙")` — a default **and** a completion list, offered without
 * `require-match`, so a value outside it is allowed (`ADR-0247`).
 */
describe('a template that asks for its blanks', () => {
  it('reads one entry per question, with the default it wrote', () => {
    expect(readTemplateBlanks('* 会议\n** %^{主题}\n记录人：%^{记录人|我}')).toEqual([
      { index: 0, question: '主题', default: null, options: [] },
      { index: 1, question: '记录人', default: '我', options: [] },
    ]);
  });

  it('asks again for a question written twice', () => {
    // Org asks per occurrence, and the two answers may differ — a template that
    // could not say "the same name twice" is a different template.
    expect(readTemplateBlanks('%^{名字} 与 %^{名字}')).toHaveLength(2);
  });

  it('reads a completion list as a default plus what the reader may pick', () => {
    /*
     * Measured on Emacs 31.1 / Org 9.8.7 (`org-capture-fill-template` with the
     * reader stubbed), for `%^{选项|甲|乙}`:
     *
     *   (:completing "选项 (default 甲): " :collection ("乙") :require-match nil
     *    :initial nil :def "甲")
     *
     * So the **first** value is the default an empty field means, the rest are
     * offered, and `require-match` nil means writing something else is allowed.
     * `ADR-0247` records the measurement; before it, this file read the shape as
     * "not a default at all" and left the whole blank as written.
     */
    expect(readTemplateBlanks('%^{选项|甲|乙}')).toEqual([
      { index: 0, question: '选项', default: '甲', options: ['乙'] },
    ]);
    expect(readTemplateBlanks('%^{选项|甲|乙|丙}')[0]?.options).toEqual(['乙', '丙']);
    // Nobody answered: the default is what Org would have taken.
    expect(expandTemplate('%^{选项|甲|乙}')).toBe('甲');
    // An answer may be something the list does not name (require-match nil).
    expect(expandTemplate('%^{选项|甲|乙}', { answers: ['丁'] })).toBe('丁');
    // An empty answer means the default, exactly as the two-part shape does.
    expect(expandTemplate('%^{选项|甲|乙}', { answers: [''] })).toBe('甲');
    expect(readTemplateBlanks('%^{}')).toEqual([]);
    expect(readTemplateBlanks('%^{|}').flatMap((blank) => blank.options)).toEqual([]);
  });

  it('fills the blanks with the answers it was given', () => {
    const template = '* 会议\n主题：%^{主题}\n记录人：%^{记录人|我}';

    expect(expandTemplate(template, { answers: ['排期', '张三'] })).toBe(
      '* 会议\n主题：排期\n记录人：张三',
    );
    // An empty answer means the template's own default (measured: Org hands it
    // to the reader as the default).
    expect(expandTemplate(template, { answers: ['排期', ''] })).toBe('* 会议\n主题：排期\n记录人：我');
    // …and with no default it means nothing was written there.
    expect(expandTemplate('%^{主题}', { answers: [''] })).toBe('');
  });

  it('leaves a blank nobody answered visible', () => {
    /*
     * A caller that did not ask (or a blank the form skipped) must not silently
     * delete the shape: the user sees what still has to be filled in, which is
     * the same rule `%<x>` follows.
     */
    expect(expandTemplate('主题：%^{主题}', { answers: [] })).toBe('主题：%^{主题}');
    // Unless the template itself said what to use.
    expect(expandTemplate('记录人：%^{记录人|我}', { answers: [] })).toBe('记录人：我');
  });

  it('takes an answer literally, and still expands the date', () => {
    // A name that contains `%<…>` is the name somebody typed.
    expect(expandTemplate('%<%Y>-%^{名字}', { now: new Date(2026, 8, 14), answers: ['%<%Y>'] })).toBe(
      '2026-%<%Y>',
    );
  });
});
