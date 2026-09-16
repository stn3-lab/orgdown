/**
 * Whether a plugin was written for this version of OrgDown (`ADR-0143`).
 *
 * `ADR-0003`'s manifest example has carried `engines: { "orgdown": ">=0.1" }`
 * since the plugin design was written, and nothing read it: a plugin written
 * against a protocol that has since changed would be loaded, run, and fail in
 * ways nobody could explain. The rule this file implements is the one the plugin
 * review asked for (`plugin-architecture-review.md` §5.3) — a plugin that does
 * not match is **not loaded**, and the reason is something the settings can show.
 *
 * Two decisions worth keeping visible:
 *
 * * **The range language is npm's**, not a subset invented here
 *   (`semver.satisfies`). A range we cannot read at all is *unreadable*, which
 *   is a different verdict from *unsatisfied* — the first is a manifest we
 *   cannot judge, the second is one we judged and refused — and both keep the
 *   plugin out, for the same reason `ADR-0003` refuses an unknown permission.
 * * **A missing `engines` is not a refusal.** Every plugin written before this
 *   existed declares nothing, and reading that as "incompatible" would break the
 *   installs that already work. No requirement is no requirement.
 */

import { satisfies, validRange } from 'semver';

/** The engine a plugin asks about; the manifest has a map, and this is its key. */
export const ENGINE_NAME = 'orgdown';

/** What a plugin's `engines.orgdown` says, once it has been judged. */
export type EngineVerdict =
  /** A range was declared, and this version is inside it. */
  | 'satisfied'
  /** A range was declared, and this version is outside it. */
  | 'unsatisfied'
  /** A range was declared, and it is not a range we can read. */
  | 'unreadable';

/**
 * Judges one requirement.
 *
 * @param range - `engines.orgdown` as the manifest spells it.
 * @param version - The application version to test.
 * @returns Which of the three verdicts holds.
 */
export const judgeEngine = (range: string, version: string): EngineVerdict => {
  const wanted = range.trim();
  if (wanted === '' || validRange(wanted) === null) {
    return 'unreadable';
  }
  return satisfies(version, wanted) ? 'satisfied' : 'unsatisfied';
};

/**
 * What to tell the user about a plugin that was not loaded, or `null` when it
 * matches.
 *
 * The sentence names both sides — what the plugin asked for and what this
 * application is — because "不兼容" alone tells nobody whether to update OrgDown
 * or the plugin.
 *
 * @param range - `engines.orgdown`, or `null` when the manifest declares none.
 * @param version - The application version.
 * @returns The reason to show, or `null` when nothing is wrong.
 */
export const engineMismatch = (range: string | null, version: string): string | null => {
  if (range === null) {
    return null;
  }
  const verdict = judgeEngine(range, version);
  if (verdict === 'satisfied') {
    return null;
  }
  return verdict === 'unreadable'
    ? `它要求 OrgDown 的版本是 ${JSON.stringify(range.trim())}，这个写法读不懂（现在是 ${version}）。`
    : `它要求 OrgDown 的版本是 ${range.trim()}，现在是 ${version}。`;
};
