/**
 * The rules that tag what they match (`F-IA-002` US-IA-002.4, US-IA-002.6).
 *
 * A rule is a condition and an act, and both are the user's: the condition is a
 * query — the same syntax the search box speaks, so a rule can be written and
 * tried as a search before it is kept — and the act is a list of tags to add.
 *
 * The list operations are here rather than in the settings dialog for the reason
 * the saved queries keep theirs together: the dialog and whatever else changes
 * the list must not end up with two ideas of what "the same rule" means.
 */

import { tagNameFrom } from '@orgdown/orgdown-core';
import {
  normaliseRuleTags,
  type TagRule,
} from '@/shared/lib/settings/workspace-settings';

/** What the rules did to one document, for the line that says so. */
export interface AppliedRules {
  /** Names of the rules that matched, in list order. */
  readonly rules: readonly string[];
  /** Tags that were actually added. */
  readonly tags: readonly string[];
}

/** The name a rule is matched by, for "the same rule" questions. */
const sameName = (left: string, right: string): boolean =>
  left.trim().toLowerCase() === right.trim().toLowerCase();

/**
 * Splits what somebody typed into tags.
 *
 * People write tags with whatever separators come to hand — spaces, commas, the
 * Chinese comma, the enumeration comma, or a `#` in front — and none of those
 * differences mean anything, so they all mean "the next one". Normalising is not
 * repeated here: it is `normaliseRuleTags`, the same function the settings reader
 * uses, so what the field shows and what the file keeps are one list.
 *
 * @param input - The field's text.
 * @returns Normalised tag names.
 */
export const parseRuleTagInput = (input: string): readonly string[] =>
  normaliseRuleTags(input.split(/[\s,，、#]+/u));

/**
 * Adds a rule, or replaces the one with the same name.
 *
 * Names are the identity, as they are for views: saving under a name the user
 * already used means "this is what that rule is now". Whether the rule is
 * **running** is not part of what the dialog describes, so a rule that was
 * switched off stays switched off when its condition is edited — the alternative
 * would turn silence back into activity behind the user's back.
 *
 * @param rules - Current list.
 * @param next - The rule to add.
 * @returns The new list, in the order the list will show it.
 */
export const upsertTagRule = (
  rules: readonly TagRule[],
  next: TagRule,
): readonly TagRule[] => {
  const existing = rules.find((rule) => sameName(rule.name, next.name));
  const kept = rules.filter((rule) => !sameName(rule.name, next.name));

  return [
    ...kept,
    {
      name: next.name.trim(),
      query: next.query.trim(),
      add: next.add,
      ...(existing?.enabled === false ? { enabled: false } : {}),
    },
  ];
};

/**
 * Removes a rule by name.
 * @param rules - Current list.
 * @param name - Name to remove.
 * @returns The new list.
 */
export const removeTagRule = (rules: readonly TagRule[], name: string): readonly TagRule[] =>
  rules.filter((rule) => !sameName(rule.name, name));

/**
 * Turns a rule on or off.
 *
 * The rule itself is kept either way — a rule that is off keeps its condition
 * and its tags for the day it is turned back on — and "on" is written by
 * **leaving the field out**, because absence is what running means.
 *
 * @param rules - Current list.
 * @param name - Rule to change.
 * @param enabled - Whether it should run.
 * @returns The new list.
 */
export const setTagRuleEnabled = (
  rules: readonly TagRule[],
  name: string,
  enabled: boolean,
): readonly TagRule[] =>
  rules.map((rule) => {
    if (!sameName(rule.name, name)) {
      return rule;
    }
    // Written field by field rather than spread, because `exactOptionalPropertyTypes`
    // makes "absent" and "undefined" different answers and only one of them means on.
    const { name: ruleName, query, add } = rule;
    return enabled ? { name: ruleName, query, add } : { name: ruleName, query, add, enabled: false };
  });

/**
 * The tags a set of matched rules adds to a document.
 *
 * Only tags, and only additions: a rule cannot take a tag away, because a tag on
 * a note is a judgement the user made and a rule that can erase one is a
 * different decision from one that adds a word they chose.
 *
 * A tag the document already carries is not added again — including one carried
 * by another name's spelling (`#会议` written at the end of a line and `:会议:`
 * in a headline are one tag, `normaliseTag`'s rule) — and the same tag from two
 * rules is added once. The order is the user's: rules in list order, tags in the
 * order they were typed, which is also the order they appear on the line.
 *
 * @param rules - The rules that matched, in list order.
 * @param present - Tags the document already has, bare or written.
 * @returns Tags to add, or an empty list when there is nothing to do.
 */
export const tagsFromRules = (
  rules: readonly TagRule[],
  present: readonly string[],
): readonly string[] => {
  const already = new Set(present.map((tag) => tagNameFrom(tag)));
  const adding: string[] = [];

  for (const rule of rules) {
    if (rule.enabled === false) {
      continue;
    }
    for (const tag of rule.add) {
      if (!already.has(tag) && !adding.includes(tag)) {
        adding.push(tag);
      }
    }
  }

  return adding;
};

/**
 * The rules that are running, in list order.
 *
 * Asked before any query is run, so a workspace full of switched-off rules costs
 * one filter per capture and no reads at all.
 *
 * @param rules - Every rule the workspace has.
 * @returns The rules that may act.
 */
export const runningTagRules = (rules: readonly TagRule[]): readonly TagRule[] =>
  rules.filter((rule) => rule.enabled !== false);
