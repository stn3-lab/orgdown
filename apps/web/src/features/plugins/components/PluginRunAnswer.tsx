import { runWants } from '../model/plugin-runs';
import type { PluginRunRecord } from '../store/plugin-store';

/**
 * What a run answered, in the sentences somebody deciding reads (`ADR-0134`).
 *
 * Two surfaces ask a plugin to run and both owe the same account of it: the
 * corner notice after a command, and the workbench's own output row after
 * 「让它产一遍」. The wording lives here so the two cannot drift — a plugin does
 * not write (`ADR-0036`), so "已经替它写进时间线" and "它请求修改…（没有替你改）"
 * are different facts and must keep saying which is which.
 *
 * @param props - The run, and nothing else: everything shown is what happened.
 * @returns The answer as two lines — what it said, and what it asked for.
 */
const PluginRunAnswer = ({ run }: { readonly run: PluginRunRecord }) => {
  const wants = run.result === undefined ? null : runWants(run.result);
  /*
   * A write the application already made — because the file is one this plugin
   * produced — is not something to ask about again (`ADR-0150`). What is left is
   * the list somebody has to decide on.
   */
  /*
   * Three sentences, and a path appears in exactly one of them (`ADR-0150`): a
   * plugin that keeps one file up to date asks for it both ways — created the
   * first time, refreshed afterwards — and the application writes it once, so
   * the answer says one thing about it.
   */
  const written = new Set([...(run.created ?? []), ...(run.updated ?? [])]);
  const notApplied = wants === null ? [] : wants.writes.filter((path) => !written.has(path));
  const refusedCreates = (wants?.creates ?? []).filter((path) => !written.has(path));

  return (
    <>
      <p className="text-small text-text-primary">{run.error ?? run.result?.text}</p>
      {wants !== null && (
        <p className="text-label text-text-secondary">
          {run.written !== undefined && run.written > 0
            ? `已经替它写进时间线 ${String(run.written)} 条。`
            : ''}
          {run.created !== undefined && run.created.length > 0
            ? `已经替它新建 ${String(run.created.length)} 个文件：${run.created.join('、')}。`
            : ''}
          {refusedCreates.length > 0
            ? `它请求新建：${refusedCreates.join('、')}（没有替你建：已经有一个同名的了）。`
            : ''}
          {/*
            Two kinds of writing, and the difference is ownership (`ADR-0150`): a
            file the plugin produced is refreshed, anything else it asked to
            change is still waiting for a person.
          */}
          {run.updated !== undefined && run.updated.length > 0
            ? `已经替它更新 ${String(run.updated.length)} 个它自己产出过的文件：${run.updated.join('、')}。`
            : ''}
          {notApplied.length > 0
            ? `它请求修改：${notApplied.join('、')}（没有替你改）`
            : ''}
        </p>
      )}
    </>
  );
};

export default PluginRunAnswer;
