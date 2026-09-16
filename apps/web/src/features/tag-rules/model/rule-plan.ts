import { tagNameFrom, type ReferenceKind } from '@orgdown/orgdown-core';
import type { RuleMatch } from '@/entities/journal-entry/api/journal-repository';

/** One document a rule would change, and what it would gain. */
export interface RuleApplicationChange {
  /** Which family the document belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Note title, or the entry's first line. */
  readonly title: string;
  /** The tags this document would gain, in the rule's own order. */
  readonly adds: readonly string[];
  /** The file that holds it, which is what a write costs. */
  readonly path: string;
}

/** What running a rule over the past would do, before it does anything. */
export interface RuleApplicationPlan {
  /** The rule's name, for the dialog's own sentence. */
  readonly rule: string;
  /** The tags the rule adds, normalised the way a write would spell them. */
  readonly adds: readonly string[];
  /** How many documents the condition matches. */
  readonly matches: number;
  /** The documents that would actually change. */
  readonly changes: readonly RuleApplicationChange[];
  /** How many matches already carry every tag, and would stay untouched. */
  readonly alreadyTagged: number;
  /**
   * How many files would be rewritten.
   *
   * The number `ADR-0119` said a dialog cannot be honest about in one line: a
   * bucket file holds a week of entries, so twelve matching entries are not
   * twelve files — and a plan that said "12 条记录" while rewriting fifty files is
   * a plan that hid the cost.
   */
  readonly files: number;
}

/**
 * What a rule would do to what is already written (`F-IA-002` AC27, `ADR-0119`).
 *
 * The batch half of the automatic rules, and the reason it is a plan rather than
 * a button: a rule that reaches backwards rewrites a past the user was not
 * looking at. Nothing here writes — the caller shows this, and only a yes turns
 * it into one action.
 *
 * A document that already carries every tag the rule adds is **not** part of the
 * change: the write would be a no-op, and counting it as work would make the
 * number the user reads untrue. It is counted separately instead, because "12 of
 * these already had it" is a fact about the rule worth knowing.
 *
 * @param rule - The rule's name and the tags it adds.
 * @param matches - Everything the condition matched, from `matchingDocuments`.
 * @returns The plan.
 */
export const planRuleApplication = (
  rule: { readonly name: string; readonly add: readonly string[] },
  matches: readonly RuleMatch[],
): RuleApplicationPlan => {
  const adds = [...new Set(rule.add.map((tag) => tagNameFrom(tag)))].filter((tag) => tag !== '');
  const changes: RuleApplicationChange[] = [];
  let alreadyTagged = 0;

  for (const match of matches) {
    /*
     * Compared the way the write would compare them: a document that says
     * `#会议` already has `会议`, whatever case the rule spells it in.
     */
    const held = new Set(match.tags.map((tag) => tag.toLowerCase()));
    const missing = adds.filter((tag) => !held.has(tag.toLowerCase()));
    if (missing.length === 0) {
      alreadyTagged += 1;
      continue;
    }
    changes.push({
      kind: match.kind,
      id: match.id,
      title: match.title,
      adds: missing,
      path: match.path,
    });
  }

  return {
    rule: rule.name,
    adds,
    matches: matches.length,
    changes,
    alreadyTagged,
    files: new Set(changes.filter((change) => change.path !== '').map((change) => change.path)).size,
  };
};
