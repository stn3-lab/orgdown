import { useWorkspace } from '@/app/providers/workspace-context';
import Segmented from '@/shared/components/Segmented';
import { PAGE_SETTINGS_SECTION_CLASS } from '@/shared/components/layouts/PageFrame';
import {
  DEFAULT_INSIGHT_BUDGET,
  INSIGHT_BUDGET_MAX,
  INSIGHT_KINDS,
  INSIGHT_LABELS,
  type InsightKind,
} from '@/shared/lib/settings/insight-budget';

/**
 * How many suggestions of each kind to make, and which kinds at all
 * (`F-IA-005` AC32).
 *
 * Five rows, one per surface, each a choice of counts. **关 means the surface is
 * not drawn and the application does not ask** — for the two kinds that call the
 * user's own agent, that is the difference this setting is for: a person who
 * does not want theme suggestions should not be paying for them either.
 *
 * The choices are the numbers this feature already works in: three (a reminder),
 * five, eight, and twelve (the largest list any of them produces, `ADR-0072`).
 * A count that a settings file was hand-edited to is shown as it is, because the
 * file is the user's (`ADR-0002`).
 *
 * @returns The rendered section.
 */
const InsightsSection = () => {
  const { settings, updateSettings } = useWorkspace();
  const budget = settings.insights ?? DEFAULT_INSIGHT_BUDGET;

  /** The choices, plus whatever the file happens to hold. */
  const optionsFor = (kind: InsightKind) => {
    const values = [0, 1, 3, 5, 8, INSIGHT_BUDGET_MAX];
    if (!values.includes(budget[kind])) {
      values.push(budget[kind]);
      values.sort((left, right) => left - right);
    }
    return values.map((value) => ({
      value: String(value),
      label: value === 0 ? '关' : String(value),
    }));
  };

  return (
    <section
      aria-label="洞察"
      data-settings-surface="insights"
      className={PAGE_SETTINGS_SECTION_CLASS}
    >
      <h3 className="px-1 text-label font-semibold text-text-secondary">洞察</h3>
      <p className="mt-2 px-1 text-label text-text-secondary">
        每一种建议最多给你几条。<span className="text-text-primary">关</span>
        掉的那一种就不再出现在页面上，也不会去问 agent——省下的不只是一行字，还有一次调用。
      </p>
      {INSIGHT_KINDS.map((kind) => (
        <Segmented
          key={kind}
          label={INSIGHT_LABELS[kind]}
          options={optionsFor(kind)}
          value={String(budget[kind])}
          onChange={(value) => {
            void updateSettings({ insights: { ...budget, [kind]: Number(value) } });
          }}
        />
      ))}
    </section>
  );
};

export default InsightsSection;
