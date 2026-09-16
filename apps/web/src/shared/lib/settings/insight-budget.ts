/**
 * How many suggestions to make, and which kinds to make at all (`F-IA-005`
 * AC32).
 *
 * Five surfaces in this application propose something to read, to cite, to fill
 * in or to name: the note page's 相关发现, 旧知识 and 可能缺的一节, and the 洞察
 * page's 值得重温 and 还没有名字的主题. Each one has its own ceiling — twelve old
 * notes at the most, eight missing sections, three themes — and a reader who
 * finds one of them noisy had no way to say so other than the verdicts of
 * `ADR-0074`, which are about *this* suggestion rather than about the kind.
 *
 * So each kind gets one number, and **zero means the application stops asking**:
 * the surface is not drawn and, for the two that would call the user's agent, no
 * call is made. That is one control for the two questions the criterion asks —
 * which kinds, and how many — because for a list of suggestions they are the
 * same question: "none of these" is zero.
 *
 * The number is a **cap**, never a quota: the rule that finds candidates decides
 * what exists, and asking for more than it found does not make it find more.
 */

/** The five kinds of suggestion this application makes. */
export type InsightKind = 'revisits' | 'discoveries' | 'oldKnowledge' | 'gaps' | 'themes';

/** Every kind, in the order the settings list them. */
export const INSIGHT_KINDS: readonly InsightKind[] = [
  'revisits',
  'discoveries',
  'oldKnowledge',
  'gaps',
  'themes',
];

/** What each kind is called where the user sets it. */
export const INSIGHT_LABELS: Readonly<Record<InsightKind, string>> = {
  revisits: '值得重温',
  discoveries: '相关发现',
  oldKnowledge: '旧知识',
  gaps: '可能缺的一节',
  themes: '还没有名字的主题',
};

/**
 * The most any one kind may be asked for.
 *
 * Twelve, which is the largest ceiling this feature already gives itself
 * (`ADR-0072`): past a dozen, a list of suggestions is a reading list, and a
 * reading list is the thing these surfaces exist not to be.
 */
export const INSIGHT_BUDGET_MAX = 12;

/**
 * What each kind does when nobody has said anything.
 *
 * Not twelve for everything: these are the ceilings the five surfaces already
 * had, so an existing workspace behaves exactly as it did before this setting
 * existed — the one rule that keeps a new preference from being a silent
 * behaviour change.
 */
export const DEFAULT_INSIGHT_BUDGET: Readonly<Record<InsightKind, number>> = {
  revisits: 5,
  discoveries: 5,
  oldKnowledge: 12,
  gaps: 8,
  themes: 3,
};

/** One number per kind. */
export type InsightBudget = Readonly<Record<InsightKind, number>>;

/**
 * Reads the budget out of a settings file.
 *
 * Absent, non-numeric and out-of-range values fall back to the default for that
 * kind rather than failing the whole file: a preference is recoverable, and the
 * rest of the settings must open with it (`ADR-0002`'s spirit — the user's text
 * is the truth, and a typo in one number is not a reason to ignore the file).
 *
 * @param value - Whatever the file had under `insights`.
 * @returns A number for each kind, always.
 */
export const parseInsightBudget = (value: unknown): InsightBudget => {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const read = (kind: InsightKind): number => {
    const raw = record[kind];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return DEFAULT_INSIGHT_BUDGET[kind];
    }
    return Math.min(INSIGHT_BUDGET_MAX, Math.max(0, Math.trunc(raw)));
  };
  return {
    revisits: read('revisits'),
    discoveries: read('discoveries'),
    oldKnowledge: read('oldKnowledge'),
    gaps: read('gaps'),
    themes: read('themes'),
  };
};

/**
 * How many of one kind to offer, for a caller that has the settings.
 *
 * @param budget - The workspace's budget, if it has one.
 * @param kind - Which kind.
 * @returns The number, falling back to what that kind did before this existed.
 */
export const insightLimit = (
  budget: InsightBudget | undefined,
  kind: InsightKind,
): number => budget?.[kind] ?? DEFAULT_INSIGHT_BUDGET[kind];
