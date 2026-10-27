import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { Plus } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalRepository } from '@/app/providers/use-workspace-repositories';
import {
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
} from '@/shared/components/layouts/PageFrame';
import {
  removeTagRule,
  setTagRuleEnabled,
  upsertTagRule,
} from '../model/tag-rules';
import ApplyRuleDialog from './ApplyRuleDialog';
import TagRuleDialog from './TagRuleDialog';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';
import type { ReferenceKind } from '@orgdown/orgdown-core';

/**
 * The workspace's automatic tagging rules (`F-IA-002` US-IA-002.4, US-IA-002.6).
 *
 * A list, a switch and three verbs: a rule can be rewritten, dropped, or **run
 * over what is already written** (`ADR-0117`, `ADR-0157`). That last one was
 * `ADR-0119`'s named step — a rule that reaches backwards rewrites a past the
 * user was not looking at — and it is offered here, where the rule was written,
 * as a plan the user reads before anything is touched (`ADR-0075`'s shape).
 *
 * @returns The section, for the settings dialog.
 */
const TagRulesSection = () => {
  const { settings, updateSettings } = useWorkspace();
  const repository = useJournalRepository();
  const rules = settings.tagRules ?? [];

  const [editing, setEditing] = useState<TagRule | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  /** The rule being run over what is already written, or `null` (`AC27`). */
  const [applying, setApplying] = useState<TagRule | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  /** What the last pass did, said where the rule lives. */
  const [notice, setNotice] = useState('');

  const save = (rule: Omit<TagRule, 'enabled'>): void => {
    void updateSettings({ tagRules: upsertTagRule(rules, rule) });
    setIsAdding(false);
    setEditing(null);
  };

  const toggle = (rule: TagRule, enabled: boolean): void => {
    void updateSettings({ tagRules: setTagRuleEnabled(rules, rule.name, enabled) });
  };

  const drop = (rule: TagRule): void => {
    void updateSettings({ tagRules: removeTagRule(rules, rule.name) });
  };

  /**
   * Runs the plan the dialog showed, as one action (`ADR-0157`).
   *
   * The tags come from the rule and the targets from the plan the user just read,
   * and both go to the repository's batch writer — the same one a capture uses,
   * so a pass over the past writes what a new entry would have got, through the
   * same undo.
   */
  const apply = useMemoizedFn(
    async (rule: TagRule, targets: readonly { readonly kind: ReferenceKind; readonly id: string }[]) => {
      setIsApplying(true);
      try {
        const changed = await repository.addTagsTo(targets, rule.add);
        setNotice(
          changed.length === 0
            ? '没有需要改的：这些记录已经带着这些标签了。'
            : `整理好了：${String(targets.length)} 条记录加上了 ${rule.add
                .map((tag) => `#${tag}`)
                .join('、')}（一次 Cmd+Z 可以退回）。`,
        );
        setApplying(null);
      } finally {
        setIsApplying(false);
      }
    },
  );

  return (
    <div data-settings-surface="tag-rules" className="mt-5 border-t border-border-subtle pt-4">
      <p className="text-small text-text-secondary">自动归类规则</p>
      <p className="mt-1 text-label text-text-disabled">
        写一条规则：条件符合的记录，之后每记下一条，就自己带上这些标签。条件就是搜索框的语法，
        所以先把想找的东西搜出来、再把能用的那句抄过来，是最短的路。规则不会自己回头改已经写下的
        记录——要整理过去的，用这一行的「整理已有的…」，它会先把计划摆出来，你点头才动手。
      </p>

      {rules.length > 0 && (
        <ul className={`mt-3 ${PAGE_LEDGER_CLASS}`}>
          {rules.map((rule) => (
            <li
              key={rule.name}
              data-rule={rule.name}
              className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-small font-medium text-text-primary">{rule.name}</p>
                  <p className="mt-0.5 truncate font-mono text-label text-text-secondary">
                    {rule.query}
                  </p>
                </div>
                <label className="flex shrink-0 items-center gap-1.5 text-label text-text-secondary">
                  <input
                    type="checkbox"
                    checked={rule.enabled !== false}
                    aria-label={`${rule.name}：启用`}
                    onChange={(event) => toggle(rule, event.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer accent-brand-primary"
                  />
                  {rule.enabled === false ? '已停' : '运行中'}
                </label>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {rule.add.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-bg-subtle px-2 py-0.5 text-label text-text-secondary"
                  >
                    #{tag}
                  </span>
                ))}
                <span className="ml-auto flex gap-1">
                  <button
                    type="button"
                    onClick={() => setEditing(rule)}
                    aria-label={`编辑规则「${rule.name}」`}
                    className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice('');
                      setApplying(rule);
                    }}
                    aria-label={`整理已有的记录：${rule.name}`}
                    className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                  >
                    整理已有的…
                  </button>
                  <button
                    type="button"
                    onClick={() => drop(rule)}
                    aria-label={`删除规则「${rule.name}」`}
                    className="rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
                  >
                    删除
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setIsAdding(true)}
        className="mt-3 flex items-center gap-1.5 rounded-full border border-border-default px-3 py-1.5 text-small font-semibold text-text-primary transition-colors hover:bg-bg-ui-hover"
      >
        <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
        添加规则
      </button>

      {notice !== '' && (
        <p role="status" className="mt-2 text-label text-text-secondary">
          {notice}
        </p>
      )}

      <ApplyRuleDialog
        rule={applying}
        repository={repository}
        isBusy={isApplying}
        onApply={(targets) => {
          if (applying !== null) {
            void apply(applying, targets);
          }
        }}
        onClose={() => setApplying(null)}
      />

      <TagRuleDialog
        open={isAdding || editing !== null}
        existing={editing}
        countMatches={(query) => repository.countMatches(query)}
        onSave={save}
        onClose={() => {
          setIsAdding(false);
          setEditing(null);
        }}
      />
    </div>
  );
};

export default TagRulesSection;
