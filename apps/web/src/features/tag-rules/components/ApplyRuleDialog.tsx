import { useRequest } from 'ahooks';
import type { ReferenceKind } from '@orgdown/orgdown-core';
import Modal from '@/shared/components/Modal';
import type { JournalRepository } from '@/entities/journal-entry/api/journal-repository';
import { planRuleApplication } from '../model/rule-plan';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';

interface ApplyRuleDialogProps {
  /** The rule being run over what is already written, or `null` when closed. */
  readonly rule: TagRule | null;
  /** Reads what the condition matches. */
  readonly repository: JournalRepository;
  /** Whether a write is in flight. */
  readonly isBusy: boolean;
  /** Applies the plan, as one action. */
  readonly onApply: (targets: readonly { readonly kind: ReferenceKind; readonly id: string }[]) => void;
  /** Puts the dialog away. */
  readonly onClose: () => void;
}

/**
 * The plan before a rule touches the past (`F-IA-002` AC27, `ADR-0119`).
 *
 * `ADR-0119` said why this half is its own step: a rule that reaches backwards
 * rewrites a past the user was not looking at, and the cost — how many files,
 * not how many entries — is not something one sentence can be honest about. So
 * this shows the plan and nothing else happens until the user says yes; the write
 * itself is one action, so one `Cmd+Z` takes the whole pass back.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ApplyRuleDialog = ({ rule, repository, isBusy, onApply, onClose }: ApplyRuleDialogProps) => {
  const { data: plan, loading } = useRequest(
    async () =>
      rule === null
        ? null
        : planRuleApplication(rule, await repository.matchingDocuments(rule.query)),
    /*
     * Read when the dialog opens, not while it is closed: a plan nobody asked
     * for is a read of the whole workspace nobody asked for.
     */
    { ready: rule !== null, refreshDeps: [repository, rule] },
  );

  const current = rule === null || plan === undefined ? null : plan;

  return (
    <Modal open={rule !== null} title="整理已有的记录" onClose={onClose}>
      <p className="text-small text-text-secondary">
        {rule === null ? '' : `规则「${rule.name}」`}
      </p>

      {loading && current === null && (
        <p className="mt-3 text-small text-text-disabled">正在数……</p>
      )}

      {current !== null && (
        <>
          {current.matches === 0 ? (
            <p className="mt-3 text-small text-text-secondary">
              这条条件现在找不到任何记录，所以没有什么要整理的。
            </p>
          ) : (
            <>
              <p className="mt-3 text-small text-text-primary" role="status">
                会改动 {current.changes.length} 条记录（{current.files} 个文件），
                加上 {current.adds.map((tag) => `#${tag}`).join('、')}。
              </p>
              {current.alreadyTagged > 0 && (
                <p className="mt-1 text-label text-text-disabled">
                  另外 {current.alreadyTagged} 条已经有了这些标签，不会被动。
                </p>
              )}

              <ul className="mt-2 max-h-64 overflow-auto rounded-control bg-bg-ui px-3 py-2">
                {current.changes.slice(0, 50).map((change) => (
                  <li
                    key={`${change.kind}:${change.id}`}
                    className="truncate text-label text-text-secondary"
                  >
                    <span className="text-text-primary">{change.title}</span>
                    <span className="ml-1 text-text-disabled">
                      + {change.adds.map((tag) => `#${tag}`).join(' ')}
                    </span>
                  </li>
                ))}
              </ul>
              {current.changes.length > 50 && (
                <p className="mt-1 text-label text-text-disabled">
                  下面还有 {current.changes.length - 50} 条，上面列的是前 50 条。
                </p>
              )}
            </>
          )}

          <p className="mt-2 text-label text-text-disabled">
            动的只是标签：文字一个字都不改。整批算一个动作，一次 Cmd+Z 可以全部退回。
          </p>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={isBusy || current.changes.length === 0}
              onClick={() =>
                onApply(current.changes.map((change) => ({ kind: change.kind, id: change.id })))
              }
              className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
            >
              就这样
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:text-text-primary"
            >
              先不动
            </button>
          </div>
        </>
      )}
    </Modal>
  );
};

export default ApplyRuleDialog;
