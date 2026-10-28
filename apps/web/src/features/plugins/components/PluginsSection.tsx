import { useCallback, useEffect, useState } from 'react';
import { Plus, Puzzle, TriangleAlert, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { parseNotePath } from '@orgdown/orgdown-core';
import { usePluginOutcomeTarget } from '@/app/providers/use-workspace-repositories';
import type {
  PluginConfigValue,
  PluginInfo,
  PluginSchedule,
  PluginTrigger,
} from '@/shared/api/plugin-bridge';
import {
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_NOTICE_CLASS,
  PAGE_SETTINGS_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';
import { runPluginNow } from '../model/run-plugin';
import { appPluginStore, usePluginStore, type PluginRunRecord } from '../store/plugin-store';

/** What each permission means, in the words of somebody deciding. */
const PERMISSION_LABELS: Readonly<Record<string, string>> = {
  'workspace:read': '读取工作区文件',
  /*
   * The permission covers both halves of writing (`ADR-0140`): a **change** to a
   * file (reported, never applied) and a **new** file (`creates`, applied). The
   * label had stayed on the first half, which is the half a plugin may not do on
   * its own — the wrong promise to show somebody about to flip the switch.
   */
  'workspace:write': '请求写入工作区',
  'journal:capture': '请求写入随记',
  /*
   * The machine's own record of a day, which is not workspace text
   * (`ADR-0244`): the label says what it is about, not where it is kept,
   * because the person deciding is being asked about their own activity.
   */
  'activity:read': '读取这台机器记下的时段',
  network: '使用网络',
};

/** What each trigger means, in the words of somebody deciding. */
const TRIGGER_LABELS: Readonly<Record<PluginTrigger, string>> = {
  capture: '捕捉之后自动跑',
  command: '命令面板里一项',
  schedule: '按天/按周自动跑',
  /*
   * The fourth trigger, which this row did not know about until the vocabulary
   * came from the contract (`ADR-0192`): a plugin that transcribes is one the
   * 「转文字」 button asks (`ADR-0185`), so the label says that.
   */
  transcribe: '录音上按「转文字」时跑',
};

/** The cadence, in the words of somebody deciding — and how often it really runs. */
const SCHEDULE_LABELS: Readonly<Record<PluginSchedule, string>> = {
  day: '每天自动跑',
  week: '每周自动跑',
};

/** When a scheduled plugin last had its turn, in the reader's own clock. */
const lastRunLabel = (lastRun: string | null): string => {
  if (lastRun === null) {
    return '上次运行：还没有';
  }
  const at = new Date(lastRun);
  if (Number.isNaN(at.getTime())) {
    return '上次运行：读不出来';
  }
  const day = `${String(at.getFullYear())}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(
    at.getDate(),
  ).padStart(2, '0')}`;
  return `上次运行：${day} ${String(at.getHours()).padStart(2, '0')}:${String(
    at.getMinutes(),
  ).padStart(2, '0')}`;
};

/** One key/value row while it is being edited. */
interface ConfigRow {
  readonly key: string;
  readonly value: string;
}

/** The rows a stored configuration becomes. */
const rowsOf = (config: Readonly<Record<string, PluginConfigValue>>): readonly ConfigRow[] =>
  Object.entries(config).map(([key, value]) => ({ key, value: String(value) }));

/**
 * What a typed value means.
 *
 * The editor writes what a hand-edit would mean (`config.ts` allows strings,
 * numbers and booleans): `true`/`false` are booleans and a plain number is a
 * number, so a plugin that wants `120` is not handed `"120"` just because the
 * user typed it in a text field. Anything else is text.
 *
 * @param text - What the field holds.
 * @returns The value to store.
 */
const valueOf = (text: string): PluginConfigValue => {
  const trimmed = text.trim();
  if (trimmed === 'true') {
    return true;
  }
  if (trimmed === 'false') {
    return false;
  }
  return /^-?\d+(?:\.\d+)?$/u.test(trimmed) ? Number(trimmed) : text;
};

/**
 * One plugin's settings, as key/value rows (`F-DP-003` US3.4).
 *
 * The page does not know what any key means: it shows what is stored, lets a
 * person add, change and remove rows, and hands the result over. That is the
 * whole of the feature — a plugin that needs an API key should not require the
 * user to open a hidden folder, and a plugin author should not have to ask this
 * application to grow a settings page per plugin.
 *
 * Remounted whenever the stored configuration changes (the caller keys it by the
 * stored value), so what a row shows is always what the file says.
 *
 * @param props - The plugin whose settings these are.
 * @returns The editor.
 */
const PluginConfigEditor = ({ plugin }: { readonly plugin: PluginInfo }) => {
  /*
   * `?? {}` because an answer from something that is not this bridge may simply
   * not have the field — the same reason `pluginList` reads a missing list as an
   * empty one. A settings dialog that crashes on that is worse than one that
   * shows a plugin with nothing configured.
   */
  const [rows, setRows] = useState<readonly ConfigRow[]>(() => rowsOf(plugin.config ?? {}));
  const [trouble, setTrouble] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const write = async (next: readonly ConfigRow[]): Promise<void> => {
    setTrouble(null);
    setBusy(true);
    try {
      /*
       * A row with no key is not a setting: it is a row somebody added and has
       * not filled in yet, or one they emptied to delete it. Either way it is
       * left out rather than stored under an empty name.
       */
      const config: Record<string, PluginConfigValue> = {};
      for (const row of next) {
        const key = row.key.trim();
        if (key !== '') {
          config[key] = valueOf(row.value);
        }
      }
      const reply = await appPluginStore.setConfig(plugin.id, config);
      if ('error' in reply) {
        setTrouble(reply.error);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2">
      <p className="text-label text-text-secondary">
        配置 · 写在工作区的{' '}
        <code className="rounded-[3px] bg-bg-subtle px-1">{plugin.configFile}</code>
        ，随工作区走、可以手改；键是什么意思由插件自己解释。
      </p>

      {plugin.configError !== undefined && (
        <p className="mt-1 break-words text-label text-functional-error">
          {plugin.configError}（保存一次就会覆盖成这里的值）
        </p>
      )}
      {trouble !== null && (
        <p className="mt-1 break-words text-label text-functional-error">{trouble}</p>
      )}

      <ul className="mt-1 flex flex-col gap-1">
        {rows.map((row, index) => (
          <li key={`${String(index)}`} className="flex items-center gap-1.5">
            <input
              aria-label={`${plugin.name} 配置名 ${String(index + 1)}`}
              value={row.key}
              onChange={(event) => {
                const next = rows.map((one, at) =>
                  at === index ? { ...one, key: event.target.value } : one,
                );
                setRows(next);
              }}
              placeholder="键"
              className="w-32 shrink-0 rounded-control border border-border-default bg-bg-subtle px-1.5 py-0.5 text-label text-text-primary"
            />
            <input
              aria-label={`${plugin.name} 配置值 ${String(index + 1)}`}
              value={row.value}
              onChange={(event) => {
                const next = rows.map((one, at) =>
                  at === index ? { ...one, value: event.target.value } : one,
                );
                setRows(next);
              }}
              placeholder="值"
              className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-subtle px-1.5 py-0.5 text-label text-text-primary"
            />
            <button
              type="button"
              /*
               * Deliberately not "配置名 N": a label that is a prefix of the
               * field's own label is ambiguous to anything matching by name —
               * a screen reader hears two controls with the same start, and a
               * probe finds both (found while writing the probe).
               */
              aria-label={`删掉 ${plugin.name} 的第 ${String(index + 1)} 项`}
              onClick={() => {
                setRows(rows.filter((_one, at) => at !== index));
              }}
              className="shrink-0 rounded-control p-1 text-text-disabled transition-colors hover:text-text-primary"
            >
              <X size={12} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-1 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setRows([...rows, { key: '', value: '' }]);
          }}
          className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary"
        >
          <Plus size={12} strokeWidth={1.6} aria-hidden="true" />
          加一项
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void write(rows);
          }}
          className="rounded-control bg-bg-subtle px-2.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
        >
          保存配置
        </button>
        <span className="text-label text-text-disabled">
          空着的行不写进去；纯数字与 true/false 会存成数字与布尔
        </span>
      </div>
    </div>
  );
};

/** What one run has to show, in the words a row uses. */
const RunReport = ({ run }: { readonly run: PluginRunRecord }) => (
  <div className="mt-2 border-l-2 border-border-subtle py-0.5 pl-2">
    <p className="text-label text-text-primary">{run.error ?? run.result?.text}</p>
    {/*
      A plugin does not write. What it asked for comes back here, and lands
      through the application's own writers (`ADR-0036`) — which is why this is
      a list of what it asked for, plus the count of what the application
      actually wrote on its behalf (`ADR-0134`).
    */}
    {run.result !== undefined && run.result.captures.length > 0 && (
      <p className="mt-1 text-label text-text-secondary">
        {run.written !== undefined && run.written > 0
          ? `它请求写入随记 ${String(run.result.captures.length)} 条，已经替你写了 ${String(run.written)} 条。`
          : `它请求写入随记：${String(run.result.captures.length)} 条`}
      </p>
    )}
    {(run.created ?? []).length > 0 && (
      <p className="mt-1 text-label text-text-secondary">
        已经替你建了 {(run.created ?? []).length} 个文件：{(run.created ?? []).join('、')}
      </p>
    )}
    {refusedCreates(run).length > 0 && (
      <p className="mt-1 text-label text-text-secondary">
        它请求新建：{refusedCreates(run).join('、')}（没有替你建）
      </p>
    )}
    {/*
      Two kinds of writing, and the difference is ownership (`ADR-0150`): a file
      the plugin produced is refreshed by the application, and a change to
      anything else is still a proposal nobody has accepted.
    */}
    {(run.updated ?? []).length > 0 && (
      <p className="mt-1 text-label text-text-secondary">
        已经替它更新它自己产出过的文件：{(run.updated ?? []).join('、')}
      </p>
    )}
    {run.result !== undefined && notAppliedWrites(run).length > 0 && (
      <p className="mt-1 text-label text-text-secondary">
        它请求修改：{notAppliedWrites(run).join('、')}
        （改动没有替你落笔）
      </p>
    )}
  </div>
);

/**
 * The creations a run asked for that did **not** happen (`ADR-0150`).
 *
 * A path the application refreshed in the same run is one it wrote — the file is
 * there — so reporting its refused creation as well would say the same thing
 * twice, once wrongly.
 *
 * @param run - One run's record.
 * @returns The paths nobody created.
 */
const refusedCreates = (run: PluginRunRecord): readonly string[] => {
  const written = new Set([...(run.created ?? []), ...(run.updated ?? [])]);
  return (run.result?.creates ?? [])
    .map((file) => file.path)
    .filter((path) => !written.has(path));
};

/**
 * The changes a run asked for that were **not** made (`ADR-0150`).
 *
 * Everything it asked for, minus its own files, which the application refreshed.
 *
 * @param run - One run's record.
 * @returns The paths somebody still has to decide about.
 */
const notAppliedWrites = (run: PluginRunRecord): readonly string[] => {
  const written = new Set([...(run.created ?? []), ...(run.updated ?? [])]);
  return (run.result?.writes ?? [])
    .map((write) => write.path)
    .filter((path) => !written.has(path));
};

/**
 * The plugins this workspace has, and what a user can do with one (`ADR-0065`).
 *
 * A list with a switch and a run button, because those are the two decisions
 * `ADR-0003` describes: **enabling** is a decision about trust that the manifest
 * asks for and the user answers, and **running** is one invocation of a program
 * that already exists on this machine. Nothing here installs anything.
 *
 * Since `ADR-0134` a plugin can also ask to be woken, so the row says how: the
 * triggers it declared, in the same place as the permissions, because both are
 * things the user is agreeing to by turning it on. And the section says what
 * happened without being asked — a capture-triggered run is quiet everywhere
 * else, so this is where it is not silent at all.
 *
 * @returns The section, for the settings dialog.
 */
const PluginsSection = () => {
  const { plugins, unreadable, runs, status } = usePluginStore();
  const outcomes = usePluginOutcomeTarget();
  const [path, setPath] = useState<{ readonly id: string; readonly value: string } | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  /**
   * What an uninstall answered (`ADR-0125` §5.5).
   *
   * The row stays (the program is still installed) and so does this sentence:
   * "uninstalled" and "gone" are different facts, and the difference is the
   * user's to act on.
   */
  const [notice, setNotice] = useState<{ readonly id: string; readonly text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /**
   * What each plugin has produced, as the workspace remembers it (`ADR-0150`).
   *
   * Kept here rather than fetched inside the row because it is a fact about the
   * workspace that changes when a run happens: the list a person is looking at
   * after pressing 运行 has to include what that run just wrote.
   */
  const [produced, setProduced] = useState<Readonly<Record<string, readonly string[]>>>({});

  /** Reads one plugin's produced files back, and shows them. */
  const loadProduced = useCallback(
    async (id: string): Promise<void> => {
      const paths = await outcomes.readProduced(id);
      setProduced((current) => ({ ...current, [id]: paths }));
    },
    [outcomes],
  );

  /*
   * Read again when the section opens: the list is what somebody came here to
   * change, and a folder dropped in while the application was running should be
   * here rather than in the next session.
   */
  useEffect(() => {
    void appPluginStore.refresh({ force: true });
  }, []);

  /*
   * The files each plugin produced, read when the section opens. A plugin that
   * has never produced anything writes nothing and shows nothing — this is a
   * memory of what the application wrote on somebody's behalf, not a claim
   * about what is on disk now.
   */
  useEffect(() => {
    for (const plugin of plugins) {
      void loadProduced(plugin.id);
    }
  }, [plugins, loadProduced]);

  const toggle = async (plugin: PluginInfo, enabled: boolean): Promise<void> => {
    setTrouble(null);
    const reply = await appPluginStore.setEnabled(plugin.id, enabled);
    if ('error' in reply) {
      setTrouble(reply.error);
    }
  };

  /**
   * Takes one plugin off the list, and repeats where its program still is.
   *
   * The files are the user's and this application does not delete them
   * (`ADR-0125` §5.5), so the sentence after the act is not a footnote — it is
   * the half of "uninstall" that this application deliberately does not do.
   */
  const uninstall = async (plugin: PluginInfo): Promise<void> => {
    setTrouble(null);
    setNotice(null);
    const reply = await appPluginStore.uninstall(plugin.id);
    if ('error' in reply) {
      setTrouble(reply.error);
      return;
    }
    setNotice({
      id: plugin.id,
      text:
        reply.value.folder === ''
          ? `已经把「${plugin.name}」从启用名单里拿掉了。`
          : `已经把「${plugin.name}」从启用名单里拿掉了；程序还在 ${reply.value.folder}/，你自己删掉它。`,
    });
  };

  const run = async (plugin: PluginInfo): Promise<void> => {
    setTrouble(null);
    setBusy(plugin.id);
    try {
      const wants = plugin.permissions.includes('workspace:read');
      await runPluginNow(
        plugin,
        'manual',
        { path: wants ? (path?.id === plugin.id ? path.value : '') : undefined },
        { store: appPluginStore, outcomes },
      );
      /*
       * A run may have produced a file, so the list under the row is read again
       * — the same read the section does when it opens, so "what it produced"
       * has one answer wherever it is asked.
       */
      await loadProduced(plugin.id);
    } finally {
      setBusy(null);
    }
  };

  /*
   * Everything that ran without being asked: a capture woke it, or a cadence
   * came round (`ADR-0136`). A run the user asked for is answered where they
   * asked (the row above, or the corner notice), so it is not in this list.
   */
  const automatic = runs.filter((run) => run.via === 'capture' || run.via === 'schedule');

  return (
    <section
      aria-label="插件"
      data-settings-surface="plugins"
      className={PAGE_SETTINGS_SECTION_CLASS}
    >
      <h3 className="flex items-center gap-1.5 px-1 text-label font-medium text-text-secondary">
        <Puzzle size={14} />
        插件
      </h3>
      <p className="mt-1 px-1 text-label text-text-disabled">
        插件是这台机器上的一个程序，放在工作区的{' '}
        <code className="rounded-[3px] bg-bg-ui px-1">.orgdown/plugins/&lt;id&gt;/</code>{' '}
        里。启用只是允许应用去问它——它自己不能碰你的文件，写入永远由应用落笔。
        仓库里有一个能直接抄的 {' '}
        <code className="rounded-[3px] bg-bg-ui px-1">examples/word-count</code>。
      </p>

      {trouble !== null && (
        <p className={`${PAGE_NOTICE_CLASS} mt-2 text-functional-error`}>
          {trouble}
        </p>
      )}

      {plugins.length === 0 ? (
        <p className="mt-3 px-1 text-small text-text-secondary">
          {status === 'unknown'
            ? '正在读取…'
            : status === 'unavailable'
              ? '插件服务没有回答（浏览器里没有它，桌面客户端里它一直在）。'
              : '还没有安装插件。'}
        </p>
      ) : (
        <ul className={`mt-3 flex flex-col ${PAGE_LEDGER_CLASS}`}>
          {plugins.map((plugin) => {
            const answer = runs.find((one) => one.id === plugin.id && one.via === 'manual');
            return (
              <li key={plugin.id} className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0">
                    <span className="truncate text-small text-text-primary">{plugin.name}</span>
                    <span className="ml-2 text-label text-text-disabled">{plugin.version}</span>
                  </span>
                  <label className="flex shrink-0 items-center gap-1.5 text-label text-text-secondary">
                    <input
                      type="checkbox"
                      checked={plugin.enabled}
                      /*
                       * A plugin this version cannot run is not a plugin the user
                       * may turn on: the switch would promise something no run
                       * would honour (`ADR-0143`). It stays visible and off, with
                       * the reason underneath — the alternative is a checkbox
                       * that flips back on its own a second later.
                       */
                      disabled={!plugin.compatible}
                      onChange={(event) => {
                        void toggle(plugin, event.target.checked);
                      }}
                      className="h-3.5 w-3.5 cursor-pointer accent-brand-primary disabled:cursor-not-allowed"
                    />
                    启用
                  </label>
                </div>

                {plugin.description !== '' && (
                  <p className="mt-1 text-label text-text-secondary">{plugin.description}</p>
                )}

                {!plugin.compatible && (
                  <p className="mt-1 flex items-start gap-1 text-label text-functional-warning">
                    <TriangleAlert
                      size={12}
                      strokeWidth={1.6}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                    />
                    <span>
                      这个插件不会被运行：
                      {plugin.incompatibleReason ?? '它要求的 OrgDown 版本和现在的不一样。'}
                    </span>
                  </p>
                )}

                {/*
                  What it asks for, before the switch is flipped: the manifest is
                  the whole of what this application promises to read, and a
                  permission nobody was told about is not one they granted.
                */}
                {(plugin.permissions.length > 0 || plugin.triggers.length > 0) && (
                  <p className="mt-1 flex flex-wrap gap-1">
                    {plugin.triggers.map((trigger) => (
                      <span
                        key={trigger}
                        className="rounded-[3px] bg-brand-primary/15 px-1.5 py-0.5 text-label text-brand-primary"
                      >
                        {/*
                          A schedule knows more than "it can be woken": it knows
                          how often, and the honest chip says that instead —
                          "按天/按周自动跑" leaves the reader to look it up.
                        */}
                        {trigger === 'schedule' && plugin.schedule !== null
                          ? SCHEDULE_LABELS[plugin.schedule]
                          : TRIGGER_LABELS[trigger]}
                      </span>
                    ))}
                    {plugin.permissions.map((permission) => (
                      <span
                        key={permission}
                        className="rounded-[3px] bg-bg-subtle px-1.5 py-0.5 text-label text-text-secondary"
                      >
                        {PERMISSION_LABELS[permission] ?? permission}
                      </span>
                    ))}
                  </p>
                )}

                {plugin.schedule !== null && (
                  <p className="mt-1 text-label text-text-disabled">
                    {/*
                      "每天自动跑" without a date is a promise nobody can check,
                      and this is the one line that makes it checkable — the
                      running application is what decides when it is due
                      (`ADR-0136`), so the row says what it decided last time.
                    */}
                    {lastRunLabel(plugin.lastRun)}
                    ：在一个新的日子打开应用就会跑一次
                  </p>
                )}

                <div className="mt-2 flex items-center gap-2">
                  {plugin.permissions.includes('workspace:read') && (
                    <input
                      aria-label={`${plugin.name} 要读的文件`}
                      value={path?.id === plugin.id ? path.value : ''}
                      onChange={(event) => setPath({ id: plugin.id, value: event.target.value })}
                      placeholder="notes/reading.org"
                      className="min-w-0 flex-1 rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-label text-text-primary"
                    />
                  )}
                  <button
                    type="button"
                    disabled={!plugin.enabled || busy === plugin.id}
                    onClick={() => {
                      void run(plugin);
                    }}
                    className="shrink-0 rounded-control bg-bg-subtle px-3 py-1 text-label text-text-secondary transition-colors hover:text-text-primary disabled:cursor-not-allowed disabled:text-text-disabled"
                  >
                    运行
                  </button>
                  {/*
                    Uninstall takes the name off the list and leaves the folder,
                    so it is one click rather than the two the note page uses for
                    deleting a document: nothing here is destroyed (`ADR-0125`
                    §5.5). The sentence under the row says what is left.
                  */}
                  <button
                    type="button"
                    onClick={() => {
                      void uninstall(plugin);
                    }}
                    title="从启用名单里拿掉（程序文件不会被删）"
                    className="shrink-0 rounded-control px-2 py-1 text-label text-text-disabled transition-colors hover:bg-bg-subtle hover:text-text-primary"
                  >
                    卸载
                  </button>
                </div>

                {notice?.id === plugin.id && (
                  <p role="status" className="mt-1 text-label text-text-secondary">
                    {notice.text}
                  </p>
                )}

                {answer !== undefined && <RunReport run={answer} />}

                {(produced[plugin.id] ?? []).length > 0 && (
                  <div className="mt-1.5">
                    <p className="text-label text-text-secondary">
                      它产出过的文件（{String((produced[plugin.id] ?? []).length)}）
                    </p>
                    <ul className="mt-0.5 flex flex-col">
                      {(produced[plugin.id] ?? []).map((path) => {
                        /*
                         * A file this workspace can open as a note is a link;
                         * anything else is its path. A produced file usually
                         * lives in `journal/attachments/` — that is what the
                         * guide recommends — and there is no page for it, so
                         * pretending otherwise would be a link to nothing.
                         */
                        const slug = parseNotePath(path);
                        return (
                          <li key={path} className="truncate text-label">
                            {slug === null ? (
                              <span className="text-text-secondary">{path}</span>
                            ) : (
                              <Link
                                to={`/notes/${encodeURIComponent(slug)}`}
                                className="text-brand-primary hover:underline"
                              >
                                {path}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-0.5 text-label text-text-disabled">
                      再运行一次，它写回这些文件时应用会直接刷新——那是它自己的产出物；
                      它想改别的文件时只能提出请求。
                    </p>
                  </div>
                )}

                {/*
                  Keyed by what is stored: saving asks the bridge, the bridge
                  answers with the list as it stands, and the row that comes back
                  is seeded from the file again (`ADR-0125` §5.2).
                */}
                <PluginConfigEditor
                  key={`${plugin.id}:${JSON.stringify(plugin.config)}:${plugin.configError ?? ''}`}
                  plugin={plugin}
                />
              </li>
            );
          })}
        </ul>
      )}

      {/*
        A folder the host could not read (`ADR-0193`). It has no name, no
        permissions and nothing to switch — but somebody copied it in and came
        here looking for it, so the list is exactly where the reason belongs.
        The sentence is the host's own, the same one `pnpm plugin:check` prints.
      */}
      {unreadable.length > 0 && (
        <ul
          className={`mt-3 flex flex-col ${PAGE_LEDGER_CLASS}`}
          aria-label="读不了的插件文件夹"
        >
          {unreadable.map((entry) => (
            <li key={entry.folder} className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}>
              <span className="truncate text-small text-text-primary">{entry.folder}</span>
              <p className="mt-0.5 text-label text-functional-warning">
                这个文件夹没有读成插件：{entry.error}
              </p>
              <p className="mt-0.5 text-label text-text-disabled">
                修好之后回到这里，它就会出现在上面。
              </p>
            </li>
          ))}
        </ul>
      )}

      {automatic.length > 0 && (
        <div className="mt-4 px-1">
          {/*
            Session state, and it says so. What a plugin *wrote* is in the
            timeline and stays there; what it *said* while nobody was looking is
            a note for this sitting, and pretending otherwise would mean a second
            store for a log (`ADR-0002`'s test, applied to a log).
          */}
          <h4 className="text-label text-text-secondary">这次打开期间自动运行过</h4>
          <ul className={`mt-1 flex flex-col ${PAGE_LEDGER_CLASS}`}>
            {automatic.map((run) => (
              <li
                key={`${run.id}-${String(run.at)}`}
                className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}
              >
                <p className="text-label text-text-primary">{run.name}</p>
                <RunReport run={run} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export default PluginsSection;
