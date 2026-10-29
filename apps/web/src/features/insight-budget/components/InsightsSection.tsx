import { useWorkspace } from '@/app/providers/workspace-context';
import ChoiceGroup from '@/shared/components/settings/ChoiceGroup';
import SettingRow from '@/shared/components/settings/SettingRow';
import SubSectionHead from '@/shared/components/settings/SubSectionHead';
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
      className="mt-7 border-t border-border-toolbar pt-5"
    >
      <SubSectionHead
        title="洞察"
        note="每一种建议最多几条；关掉的那一种不再出现在页面上，也不会去问 agent。"
      />
      {INSIGHT_KINDS.map((kind) => (
        <SettingRow key={kind} title={INSIGHT_LABELS[kind]}>
          <ChoiceGroup
            label={INSIGHT_LABELS[kind]}
            options={optionsFor(kind)}
            value={String(budget[kind])}
            onChange={(value) => {
              void updateSettings({ insights: { ...budget, [kind]: Number(value) } });
            }}
          />
        </SettingRow>
      ))}
    </section>
  );
};

export default InsightsSection;
