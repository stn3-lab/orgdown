import { describe, expect, it } from 'vitest';
import {
  parseRuleTagInput,
  removeTagRule,
  runningTagRules,
  setTagRuleEnabled,
  tagsFromRules,
  upsertTagRule,
} from './tag-rules';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';

const rule = (name: string, query: string, add: readonly string[]): TagRule => ({
  name,
  query,
  add,
});

describe('parseRuleTagInput', () => {
  it('reads the separators people actually type, and normalises each tag', () => {
    // Spaces, a comma, the Chinese comma, the enumeration comma and a `#` all
    // mean the same thing: the next tag starts here.
    expect(parseRuleTagInput('#会议 待跟进,客户、复盘 ， 记录')).toEqual([
      '会议',
      '待跟进',
      '客户',
      '复盘',
      '记录',
    ]);
  });

  it('drops blanks and repeats', () => {
    expect(parseRuleTagInput('  #甲   #甲  ')).toEqual(['甲']);
    expect(parseRuleTagInput('   ')).toEqual([]);
  });
});

describe('upsertTagRule', () => {
  it('adds a rule at the end of the list', () => {
    const rules = [rule('甲', 'tag:甲', ['一'])];

    expect(upsertTagRule(rules, rule('乙', 'tag:乙', ['二']))).toEqual([
      rule('甲', 'tag:甲', ['一']),
      rule('乙', 'tag:乙', ['二']),
    ]);
  });

  it('replaces the rule with the same name, and keeps it switched off', () => {
    const rules = [{ ...rule('甲', 'tag:甲', ['一']), enabled: false }];
    const saved = upsertTagRule(rules, rule('甲', 'tag:甲 or tag:乙', ['二']));

    /*
     * Editing a condition is not the same act as switching a rule on: the first
     * is about what the rule says, the second is about whether it may act. A
     * save that quietly resumed a paused rule would be activity the user did not
     * ask for.
     */
    expect(saved).toEqual([
      { name: '甲', query: 'tag:甲 or tag:乙', add: ['二'], enabled: false },
    ]);
  });

  it('matches names without regard to case or surrounding spaces', () => {
    const rules = [rule('Meeting', 'tag:meeting', ['x'])];

    expect(upsertTagRule(rules, rule(' meeting ', 'tag:meeting', ['y']))).toHaveLength(1);
  });
});

describe('removeTagRule', () => {
  it('drops the rule with that name and keeps the rest', () => {
    const rules = [rule('甲', 'tag:甲', ['一']), rule('乙', 'tag:乙', ['二'])];

    expect(removeTagRule(rules, '甲')).toEqual([rule('乙', 'tag:乙', ['二'])]);
    expect(removeTagRule(rules, '没有这个')).toEqual(rules);
  });
});

describe('setTagRuleEnabled', () => {
  it('turns a rule off, and back on by forgetting the field', () => {
    const rules = [rule('甲', 'tag:甲', ['一'])];
    const off = setTagRuleEnabled(rules, '甲', false);

    expect(off).toEqual([{ name: '甲', query: 'tag:甲', add: ['一'], enabled: false }]);
    /*
     * "Running" is the absence of the field rather than `true`, so a file that
     * has never heard of this setting and one that says `true` are the same
     * rule — which is what keeps the default expressible.
     */
    expect(setTagRuleEnabled(off, '甲', true)).toEqual([rule('甲', 'tag:甲', ['一'])]);
  });

  it('leaves rules it was not asked about alone', () => {
    const rules = [rule('甲', 'tag:甲', ['一']), rule('乙', 'tag:乙', ['二'])];

    expect(setTagRuleEnabled(rules, '乙', false)[0]).toBe(rules[0]);
  });
});

describe('tagsFromRules', () => {
  it('adds what the rules ask for, in the order they were written', () => {
    const rules = [rule('甲', 'tag:甲', ['一', '二']), rule('乙', 'tag:乙', ['三'])];

    expect(tagsFromRules(rules, [])).toEqual(['一', '二', '三']);
  });

  it('does not add a tag the document already carries, however it was written', () => {
    /*
     * `#会议` at the end of a line and `:会议:` in a headline are one tag, so a
     * rule that adds it is the same as a rule that adds nothing.
     */
    expect(tagsFromRules([rule('甲', 'tag:甲', ['会议', '待跟进'])], ['#会议'])).toEqual(['待跟进']);
    expect(tagsFromRules([rule('甲', 'tag:甲', ['会议'])], ['会议'])).toEqual([]);
  });

  it('adds a tag two rules both ask for exactly once', () => {
    const rules = [rule('甲', 'tag:甲', ['同一']), rule('乙', 'tag:乙', ['同一'])];

    expect(tagsFromRules(rules, [])).toEqual(['同一']);
  });

  it('ignores a rule that is switched off', () => {
    const rules = [{ ...rule('甲', 'tag:甲', ['一']), enabled: false }];

    expect(tagsFromRules(rules, [])).toEqual([]);
  });
});

describe('runningTagRules', () => {
  it('keeps the rules that may act, in list order', () => {
    const rules = [
      rule('甲', 'tag:甲', ['一']),
      { ...rule('乙', 'tag:乙', ['二']), enabled: false },
      rule('丙', 'tag:丙', ['三']),
    ];

    expect(runningTagRules(rules).map((entry) => entry.name)).toEqual(['甲', '丙']);
  });
});
