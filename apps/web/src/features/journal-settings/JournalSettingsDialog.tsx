import { useMemo, useState } from 'react';
import { useRequest } from 'ahooks';
import {
  DEFAULT_CAPTURE_SHORTCUTS,
  JOURNAL_DIRECTORY,
  type CaptureShortcuts,
  type JournalGranularity,
} from '@orgdown/orgdown-core';
import {
  DEFAULT_EXPORT_LAYOUT,
  EXPORT_THEMES,
  EXPORT_TEXT_SIZES,
  PAGE_MARGINS,
  PAGE_ORIENTATIONS,
  PAGE_SIZES,
  type ExportLayout,
} from '@orgdown/orgdown-export';
import { useWorkspace } from '@/app/providers/workspace-context';
import { createAgentBridge } from '@/shared/api/agent-bridge';
import {
  describeRecordedDay,
  readRecordedActivity,
} from '@/shared/lib/activity/recorded-activity';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  exportPreviewAspect,
  exportPreviewHtml,
} from '@/features/journal-export/model/export-preview';
import { contributedThemesOf } from '@/features/journal-export/model/contributed-themes';
import { usePluginStore } from '@/features/plugins/store/plugin-store';
import { DEFAULT_DEADLINE_WARNING_DAYS } from '@/shared/lib/settings/deadline-warning';
import { DEFAULT_EDITOR_MODE, type EditorMode } from '@/shared/lib/settings/editor-mode';
import {
  DEFAULT_PREVIEW_MODE,
  type PreviewMode,
} from '@/shared/lib/settings/preview-mode';
import CaptureChordRow from './components/CaptureChordRow';
import WorkspaceSwitcher from './components/WorkspaceSwitcher';
import TranscriberSection from './components/TranscriberSection';
import ClipSection from '@/features/quick-capture/components/ClipSection';
import PluginsSection from '@/features/plugins/components/PluginsSection';
import TagRulesSection from '@/features/tag-rules/components/TagRulesSection';
import InsightsSection from '@/features/insight-budget/components/InsightsSection';
import TemplatesSection from '@/features/templates/components/TemplatesSection';
import { clientEnv } from '@/shared/config/env';
import type { AppearancePreference } from '@/shared/lib/settings/appearance';
import {
  DEFAULT_INTERFACE_THEME,
  INTERFACE_THEMES,
  type InterfaceThemeId,
} from '@/shared/theme/interface-theme';
import {
  DEFAULT_READING_WIDTH,
  type ReadingWidth,
} from '@/shared/lib/settings/reading-width';
import { DEFAULT_TEXT_SIZE, type TextSize } from '@/shared/lib/settings/text-size';
import type { ChatPlacement } from '@/shared/lib/settings/workspace-settings';
import Modal from '@/shared/components/Modal';
import Segmented from '@/shared/components/Segmented';
import {
  PAGE_SETTINGS_GROUP_CLASS,
  PAGE_SETTINGS_ROW_CLASS,
  PAGE_SETTINGS_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

const GRANULARITY_OPTIONS: readonly { readonly value: JournalGranularity; readonly label: string }[] =
  [
    { value: 'daily', label: '每天一个文件' },
    { value: 'weekly', label: '每周一个文件' },
    { value: 'monthly', label: '每月一个文件' },
    { value: 'yearly', label: '每年一个文件' },
  ];

const APPEARANCE_OPTIONS: readonly {
  readonly value: AppearancePreference;
  readonly label: string;
}[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

/** The visual languages this build can use. */
const INTERFACE_THEME_OPTIONS: readonly {
  readonly value: InterfaceThemeId;
  readonly label: string;
}[] = INTERFACE_THEMES.map((theme) => ({ value: theme.id, label: theme.name }));

/** How wide a document is drawn (`ADR-0059`), in the words the user reads. */
const READING_WIDTH_OPTIONS: readonly { readonly value: ReadingWidth; readonly label: string }[] = [
  { value: 'compact', label: '窄' },
  { value: 'comfortable', label: '默认' },
  { value: 'wide', label: '宽' },
];

/** How large a document's text is (`ADR-0059`). */
const TEXT_SIZE_OPTIONS: readonly { readonly value: TextSize; readonly label: string }[] = [
  { value: 'small', label: '小' },
  { value: 'default', label: '默认' },
  { value: 'large', label: '大' },
];

const GROUPING_OPTIONS: readonly { readonly value: 'day' | 'month'; readonly label: string }[] = [
  { value: 'day', label: '按天' },
  { value: 'month', label: '按月' },
];

/** Where the chat lives (`F-IA-009`), in the words the user reads. */
const CHAT_PLACEMENT_OPTIONS: readonly {
  readonly value: ChatPlacement;
  readonly label: string;
}[] = [
  { value: 'dock', label: '右侧停靠' },
  { value: 'home', label: '首页对话' },
  { value: 'off', label: '关闭' },
];

/**
 * How the text is drawn while editing (`ADR-0044`), in the user's words.
 *
 * "实时预览" and "源码" are the names Obsidian uses for the same two modes, and
 * the second label says what it is for: somebody who wants to see the file.
 */
const EDITOR_MODE_OPTIONS: readonly { readonly value: EditorMode; readonly label: string }[] = [
  { value: 'live', label: '实时预览' },
  { value: 'source', label: '源码' },
];

/**
 * How an embedded video is drawn before anybody asks for it (`F-OE-006` AC9),
 * in the user's words: what it costs is a request to the video site.
 */
const PREVIEW_MODE_OPTIONS: readonly { readonly value: PreviewMode; readonly label: string }[] = [
  { value: 'card', label: '卡片' },
  { value: 'inline', label: '常驻' },
];

/**
 * When to be nudged into a weekly review (`F-LR-003` US3.6).
 *
 * A short list rather than a picker of every hour: the question is "which
 * evening", and a control that offers four answers is one people actually
 * answer. `关闭` is the first choice because it is the default, and because a
 * product that cannot be told to stop reminding is one people stop listening to.
 */
const REVIEW_WEEKDAYS: readonly { readonly value: number; readonly label: string }[] = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
];

/**
 * The hours worth offering.
 *
 * Morning to night rather than an hour picker: someone who reviews over coffee
 * and someone who reviews before bed are both answering the same question, and
 * the point of the control is to be answerable.
 */
const REVIEW_HOURS: readonly number[] = [6, 9, 12, 18, 21];

/*
 * The export choices, in the words the user reads. The values come from the
 * export package, so a theme cannot exist in the settings file and be missing
 * from this list.
 */
const THEME_LABELS: Readonly<Record<(typeof EXPORT_THEMES)[number], string>> = {
  auto: '跟随系统',
  paper: '纸感',
  night: '深色',
  serif: '书卷',
};

const PAGE_LABELS: Readonly<Record<(typeof PAGE_SIZES)[number], string>> = {
  a4: 'A4',
  a5: 'A5',
  letter: 'Letter',
  legal: 'Legal',
};

const ORIENTATION_LABELS: Readonly<Record<(typeof PAGE_ORIENTATIONS)[number], string>> = {
  portrait: '纵向',
  landscape: '横向',
};

const MARGIN_LABELS: Readonly<Record<(typeof PAGE_MARGINS)[number], string>> = {
  narrow: '窄',
  normal: '常规',
  wide: '宽',
};

const TEXT_SIZE_LABELS: Readonly<Record<(typeof EXPORT_TEXT_SIZES)[number], string>> = {
  small: '小',
  medium: '中',
  large: '大',
};

/** Pairs the values the package knows with the words this dialog shows. */
const labelled = <T extends string>(
  values: readonly T[],
  labels: Readonly<Record<T, string>>,
): readonly { readonly value: T; readonly label: string }[] =>
  values.map((value) => ({ value, label: labels[value] }));

/**
 * How far ahead a deadline is counted down, in days.
 *
 * `0` is a choice and not an absence: somebody who wants dates and no countdown
 * says so here rather than by turning reminders off.
 */
const WARNING_DAY_OPTIONS = [
  { value: '0', label: '不提醒' },
  { value: '3', label: '3 天' },
  { value: '7', label: '7 天' },
  { value: '14', label: '14 天' },
  { value: '30', label: '30 天' },
] as const;

/** One row of choices, drawn the way the rest of this dialog draws them. */

interface JournalSettingsDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
  /**
   * Downloads the workspace as a zip of its own files (`ADR-0180`).
   *
   * @returns How many files went in, and which could not be read.
   */
  readonly onExport: () => Promise<{ readonly files: number; readonly unreadable: readonly string[] }>;
}

/**
 * Workspace settings, kept out of the reading surface.
 *
 * Storage notices and period options used to sit in banners above the journal;
 * moving them here means the page is content, and configuration is something
 * the user opens deliberately.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const JournalSettingsDialog = ({ open, onClose, onExport }: JournalSettingsDialogProps) => {
  const { storage, isSovereign, canConnectDirectory, connectDirectory, settings, updateSettings } =
    useWorkspace();
  /** The themes the workspace's plugins contribute (`ADR-0160`). */
  const { plugins } = usePluginStore();
  const contributedThemes = contributedThemesOf(plugins);
  /** The layout the export section edits, before its first change. */
  const layout: ExportLayout = settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT;
  /** The capture chords in force, before this session's first change. */
  const shortcuts: CaptureShortcuts = settings.captureShortcuts ?? DEFAULT_CAPTURE_SHORTCUTS;
  /** How far ahead a deadline is counted down, before this session's first change. */
  const warningDays = settings.deadlineWarningDays ?? DEFAULT_DEADLINE_WARNING_DAYS;
  const [isConnecting, setIsConnecting] = useState(false);
  /** What the last export did, so the section can say it rather than nothing. */
  const [exported, setExported] = useState<
    { readonly files: number; readonly unreadable: readonly string[] } | null
  >(null);
  const bridge = useMemo(() => createAgentBridge(clientEnv.apiBaseUrl), []);
  /*
   * Detection runs when the dialog opens rather than at startup: installing an
   * agent is something the user does in a terminal, and the next look at this
   * section should notice it without a reload.
   */
  const catalogue = useRequest(async () => bridge.list(), {
    ready: open,
    // The failure is shown in this section, where the user can act on it; a
    // second copy in the console is noise.
    onError: () => undefined,
  });
  const agents = catalogue.data?.agents ?? [];
  const availableAgents = agents.filter((agent) => agent.available);
  const isDetecting = open && catalogue.data === undefined && catalogue.error === undefined;
  /*
   * What the machine has recorded today, read from the record itself rather than
   * promised: this is the one switch whose effect happens while nobody is
   * looking, and "it is on" says nothing about whether anything landed.
   */
  const { data: recordedDay } = useRequest(
    async () =>
      readRecordedActivity(storage, { day: toLocalDay(new Date()), now: new Date() }),
    { ready: open, refreshDeps: [storage, settings.activityCapture] },
  );
  const activityStatus = describeRecordedDay(recordedDay ?? { recorded: false, segments: [] }, {
    enabled: settings.activityCapture === true,
  });

  return (
    <Modal open={open} title="设置" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">设置</h2>

      {/*
        Appearance first: it is the setting people look for before the others,
        and it is the one whose effect is immediately visible behind the dialog.
      */}
      <section data-settings-surface="appearance" className="mt-5">
        <h3 className="px-1 text-label font-medium text-text-secondary">外观</h3>
        <Segmented
          label="明暗"
          options={APPEARANCE_OPTIONS}
          value={settings.appearance ?? 'system'}
          onChange={(appearance) => {
            void updateSettings({ appearance });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          跟随系统会随设备的深色模式切换；选择保存在这个工作区里。
        </p>

        <Segmented
          label="界面主题"
          options={INTERFACE_THEME_OPTIONS}
          value={settings.interfaceTheme ?? DEFAULT_INTERFACE_THEME}
          onChange={(interfaceTheme) => {
            void updateSettings({ interfaceTheme });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          主题决定材质、圆角与排版密度；明暗选择独立生效。这里以后可以继续增加更多工作界面主题。
        </p>

        <Segmented
          label="正文行宽"
          options={READING_WIDTH_OPTIONS}
          value={settings.readingWidth ?? DEFAULT_READING_WIDTH}
          onChange={(readingWidth) => {
            void updateSettings({ readingWidth });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          只影响显示文档的地方——随记与文稿；多列网格和看板按各自布局需要宽度。
        </p>

        <Segmented
          label="正文字号"
          options={TEXT_SIZE_OPTIONS}
          value={settings.textSize ?? DEFAULT_TEXT_SIZE}
          onChange={(textSize) => {
            void updateSettings({ textSize });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          放大的是文档本身：阅读面与编辑器一起变，界面与元数据不变。
        </p>

        <Segmented
          label="随记分组"
          options={GROUPING_OPTIONS}
          value={settings.groupEntriesBy ?? 'day'}
          onChange={(groupEntriesBy) => {
            void updateSettings({ groupEntriesBy });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          只改变阅读时的分区与折叠单位，文件布局不变。
        </p>

        <Segmented
          label="编辑模式"
          options={EDITOR_MODE_OPTIONS}
          value={settings.editorMode ?? DEFAULT_EDITOR_MODE}
          onChange={(editorMode) => {
            void updateSettings({ editorMode });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          实时预览把文字画成写好的样子，光标进入某个元素时它的语法会回来；源码模式始终显示全部字符。
          两种模式都不会改动文件里的字。
        </p>

        {/*
          The second half of the same question (`ADR-0257`): the mode decides how
          much of the *file* is on screen, and this decides whether the things a
          line carries — a state, a priority, a tag list, a moment, a planning
          line, a property drawer — are drawn as what they mean. Off by default,
          because a value is information rather than punctuation, and turning it
          on is the writer asking for the reader's view.
        */}
        <label className="mt-3 flex items-start gap-2 text-small text-text-secondary">
          <input
            type="checkbox"
            checked={settings.renderValues === true}
            onChange={(event) => {
              void updateSettings({ renderValues: event.target.checked });
            }}
            className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
          />
          <span>
            把值画成形状
            <span className="mt-0.5 block text-label text-text-disabled">
              <code>TODO</code>、<code>[#A]</code>、<code>:标签:</code>、时间戳、计划行与属性抽屉按意思画出来
              （时间戳说成「2026年9月21日 周一」），阅读面与编辑器同一个口径。只在实时预览下生效，
              光标进入某个元素时它的写法会回来，文件里的字一个都不改。
            </span>
          </span>
        </label>

        {/*
          How a video is drawn before anybody asks for it (`F-OE-006` AC9). The
          card is the default because this application is local-first: a page
          that contacts three video sites the moment a note opens is the thing
          the card exists to prevent (`ADR-0095`).
        */}
        <Segmented
          label="视频预览"
          options={PREVIEW_MODE_OPTIONS}
          value={settings.previewMode ?? DEFAULT_PREVIEW_MODE}
          onChange={(previewMode) => {
            void updateSettings({ previewMode });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          卡片：先给一个播放按钮，**按下才去请求视频站点**（默认，什么都不播就不会联络谁）。
          常驻：打开文稿就把播放器画出来——方便，但每篇带视频的文稿一打开就会请求那个站点。
        </p>

        {/*
          The review is the one thing in the journal nobody remembers to do
          (`F-LR-003`): the PRD files it as "需要通知调度". Offered here as a day
          and an hour, off by default.
        */}
        <p className="mt-4 px-1 text-label font-medium text-text-secondary">回顾提醒</p>
        <div className="mt-1 flex items-center gap-2 px-1 text-label text-text-secondary">
          {/*
            Two selects rather than a row of buttons: every weekday is a real
            answer, and a control that offered four of the seven would be the
            product deciding which evenings people review on.
          */}
          <select
            aria-label="回顾提醒的星期"
            value={settings.reviewReminder === null || settings.reviewReminder === undefined ? 'off' : `${settings.reviewReminder.weekday}`}
            onChange={(event) => {
              void updateSettings({
                reviewReminder:
                  event.target.value === 'off'
                    ? null
                    : {
                        weekday: Number(event.target.value),
                        hour: settings.reviewReminder?.hour ?? 18,
                      },
              });
            }}
            className="rounded-control border border-border-subtle bg-transparent px-2 py-1 text-label text-text-primary"
          >
            <option value="off">关闭</option>
            {REVIEW_WEEKDAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </select>
          <select
            aria-label="回顾提醒的时间"
            disabled={settings.reviewReminder === null || settings.reviewReminder === undefined}
            value={settings.reviewReminder?.hour ?? 18}
            onChange={(event) => {
              void updateSettings({
                reviewReminder: {
                  weekday: settings.reviewReminder?.weekday ?? 1,
                  hour: Number(event.target.value),
                },
              });
            }}
            className="rounded-control border border-border-subtle bg-transparent px-2 py-1 text-label text-text-primary disabled:opacity-50"
          >
            {REVIEW_HOURS.map((hour) => (
              <option key={hour} value={hour}>{`${hour}:00`}</option>
            ))}
          </select>
        </div>
        <p className="mt-2 px-1 text-label text-text-secondary">
          到点后，窗口里会出现一句提醒，点一下就打开那一周的回顾；另外，<strong className="font-medium text-text-primary">任务完成一周后</strong>也会提醒你回顾它——
          两件事共用这一个开关。关掉窗口就不再提醒，什么也不会写到你的文稿里。
        </p>

        <Segmented
          label="对话"
          options={CHAT_PLACEMENT_OPTIONS}
          value={settings.chatPlacement ?? 'dock'}
          onChange={(chatPlacement) => {
            void updateSettings({ chatPlacement });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          停靠时，任何页面都能用 ⌘I 唤出右侧对话框；关掉之后它不再占用窗口。
        </p>
      </section>

      {/*
        Export appearance (`F-OI-002`). It lives beside the other workspace
        preferences because an export is the workspace leaving the house: the
        choice travels with the notes rather than with this machine.
      */}
      <section data-settings-surface="export" className={PAGE_SETTINGS_SECTION_CLASS}>
        <h3 className="px-1 text-label font-medium text-text-secondary">导出排版</h3>
        <Segmented
          label="导出主题"
          options={[
            ...labelled(EXPORT_THEMES, THEME_LABELS),
            /*
             * A theme a plugin contributed, with the plugin's name on it: this
             * is the one thing a plugin adds without a permission, and a name a
             * user cannot trace back is a name they cannot decide about
             * (`ADR-0160`).
             */
            ...contributedThemes.map((theme) => ({
              value: theme.id,
              label: `${theme.name}（${theme.source}）`,
            })),
          ]}
          value={layout.theme}
          onChange={(theme) => {
            void updateSettings({ exportLayout: { ...layout, theme } });
          }}
        />
        <Segmented
          label="纸张"
          options={labelled(PAGE_SIZES, PAGE_LABELS)}
          value={layout.page}
          onChange={(page) => {
            void updateSettings({ exportLayout: { ...layout, page } });
          }}
        />
        <Segmented
          label="方向"
          options={labelled(PAGE_ORIENTATIONS, ORIENTATION_LABELS)}
          value={layout.orientation}
          onChange={(orientation) => {
            void updateSettings({ exportLayout: { ...layout, orientation } });
          }}
        />
        <Segmented
          label="页边距"
          options={labelled(PAGE_MARGINS, MARGIN_LABELS)}
          value={layout.margin}
          onChange={(margin) => {
            void updateSettings({ exportLayout: { ...layout, margin } });
          }}
        />
        <Segmented
          label="字号"
          options={labelled(EXPORT_TEXT_SIZES, TEXT_SIZE_LABELS)}
          value={layout.textSize}
          onChange={(textSize) => {
            void updateSettings({ exportLayout: { ...layout, textSize } });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          HTML 与 PDF 用同一份排版：纸张和页边距会写进导出的文件里，别人打印时也是同样的页面。
          打印一律黑白，不跟随深色主题。
        </p>
        {/*
          The preview is the export (`F-OI-002` US-OI-002.5): the same renderer,
          the same layout object, a sample holding one of each thing the choices
          affect. Adjustable-but-invisible made these settings a guess.
        */}
        <div className="mt-3 px-1">
          <p className="text-label font-medium text-text-secondary">预览</p>
          <iframe
            title="导出预览"
            srcDoc={exportPreviewHtml(layout, contributedThemes)}
            // No scripts, no forms, no navigation: the export is a document, and
            // the frame says so rather than trusting what it is given.
            sandbox=""
            // The paper's own proportions, centred: a page is a shape, and the
            // frame is the one place that can show it.
            style={{ aspectRatio: exportPreviewAspect(layout) }}
            className="mx-auto mt-1 max-h-[26rem] w-full max-w-[19rem] rounded-card border border-border-default bg-white"
          />
          <p className="mt-1 text-label text-text-disabled">
            这是示例内容，用来看纸张、页边距、字号与主题；导出你自己的文稿时是同一套排版。
          </p>
        </div>
      </section>

      <section data-settings-surface="storage" className={PAGE_SETTINGS_SECTION_CLASS}>
        <h3 className="px-1 text-label font-medium text-text-secondary">存放位置</h3>
        <div className="mt-2 border-y border-border-subtle px-1 py-3">
        {isSovereign ? (
          <>
            <p className="text-small text-text-secondary">
              已连接到 <strong className="text-text-primary">{storage.label}</strong>，文件位于{' '}
              <code>{JOURNAL_DIRECTORY}/</code>，可直接用 Emacs 打开。
            </p>
            {/*
              The other folders this installation has worked in (`ADR-0252`).
              Only the shell has more than one — a browser's folder never
              becomes a path — and the component decides that for itself.
            */}
            <WorkspaceSwitcher />
          </>
        ) : (
          <>
            <p className="text-small text-text-secondary">
              数据目前只保存在浏览器里，清理站点数据时可能一并删除。连接本地文件夹后，内容会以纯文本写入{' '}
              <code>{JOURNAL_DIRECTORY}/</code>。
            </p>
            <p className="mt-1 text-small text-text-secondary">
              「导出全部」把写下的东西按**原来的路径**打成一个压缩包——<code>notes/</code>、
              <code>journal/</code>（含附件）的原文件——解开就是一个工作区。
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canConnectDirectory && (
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={() => {
                    setIsConnecting(true);
                    void connectDirectory().finally(() => setIsConnecting(false));
                  }}
                  className="rounded-full bg-brand-primary px-4 py-1.5 text-small font-semibold text-white disabled:opacity-50"
                >
                  {isConnecting ? '选择中…' : '选择本地文件夹'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void onExport().then(setExported);
                }}
                className="rounded-full border border-border-default px-4 py-1.5 text-small font-semibold text-text-primary"
              >
                导出全部
              </button>
            </div>
            {/*
              The button promises everything, so it has to say what "everything"
              was — and a file that could not be read is exactly what an export
              must not lose quietly (`ADR-0180`).
            */}
            {exported !== null && (
              <p role="status" className="mt-2 text-label text-text-disabled">
                {exported.files === 0
                  ? '这个工作区还没有可导出的文件。'
                  : `已导出 ${exported.files} 个文件（一个压缩包：notes/ 与 journal/ 的原文件）。`}
                {exported.unreadable.length > 0 &&
                  ` 有 ${exported.unreadable.length} 个文件读不到，没有放进压缩包：${exported.unreadable
                    .slice(0, 3)
                    .join('、')}${exported.unreadable.length > 3 ? ' 等' : ''}。`}
              </p>
            )}
          </>
        )}
        </div>
      </section>

      <section data-settings-surface="journal-period" className={PAGE_SETTINGS_SECTION_CLASS}>
        <label className="block px-1 text-label font-medium text-text-secondary" htmlFor="journal-period">
          文件周期
        </label>
        <div className="mt-2 border-y border-border-subtle px-1 py-3">
        <select
          id="journal-period"
          value={settings.journalGranularity}
          onChange={(event) => {
            void updateSettings({ journalGranularity: event.target.value as JournalGranularity });
          }}
          className="w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-small text-text-primary"
        >
          {GRANULARITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="mt-2 text-label text-text-secondary">
          只影响之后写入的位置；已有文件不会被移动或改写。
        </p>
        </div>
      </section>

      {/*
        Speech to text (`F-CI-005`): the program is a workspace setting now, so
        somebody who installed the application can choose one without exporting
        an environment variable first (`ADR-0164`).
      */}
      <TranscriberSection />

      {/*
        Which agent answers is configuration, so it belongs here rather than in
        the reading surface. The list comes from the bridge, which is the only
        part of OrgDown that can see what this machine has installed.
      */}
      <section data-settings-surface="intelligence" className={PAGE_SETTINGS_SECTION_CLASS}>
        <h3 className="px-1 text-label font-medium text-text-secondary">智能</h3>
        <div className="mt-2 border-y border-border-subtle px-1 py-3">
        {isDetecting ? (
          <p className="text-small text-text-secondary">正在检测本地 agent…</p>
        ) : catalogue.error !== undefined ? (
          <>
            <p className="text-small text-text-secondary">
              连接不上本地 agent 桥接。AI 功能由它调用你已安装的 agent。
            </p>
            <p className="mt-2 text-label text-text-secondary">
              在终端运行 <code>pnpm --filter @orgdown/api dev</code> 启动它。OrgDown
              本身不保存任何密钥。
            </p>
          </>
        ) : availableAgents.length === 0 ? (
          <p className="text-small text-text-secondary">
            未检测到可用的本地 agent。安装并登录任一受支持的 CLI（Codex CLI、
            Claude Code、Gemini CLI 等）后即可使用 AI 功能；OrgDown
            不直接调用模型，也不保存任何密钥。
          </p>
        ) : (
          <>
            <label
              className="block text-small text-text-secondary"
              htmlFor="preferred-agent"
            >
              使用的本地 agent
            </label>
            <select
              id="preferred-agent"
              value={settings.preferredAgent ?? ''}
              onChange={(event) => {
                const chosen = event.target.value;
                void updateSettings({ preferredAgent: chosen === '' ? null : chosen });
              }}
              className="mt-2 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-small text-text-primary"
            >
              <option value="">自动（由桥接选择）</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id} disabled={!agent.available}>
                  {agent.available ? agent.label : `${agent.label}（未安装）`}
                </option>
              ))}
            </select>
            <p className="mt-2 text-label text-text-secondary">
              Prompt 交给这个 agent 执行，用的是你已经登录的账号；OrgDown
              既不接触模型凭证，也不产生额外账单。
            </p>
          </>
        )}

        {/*
          A preference, not a status: it stays visible whether or not an agent is
          installed right now, because the answer to "do I want this?" does not
          depend on today's machine.
        */}
        <label className="mt-3 flex items-start gap-2 text-small text-text-secondary">
          <input
            type="checkbox"
            checked={settings.suggestTagsOnCapture === true}
            onChange={(event) => {
              void updateSettings({ suggestTagsOnCapture: event.target.checked });
            }}
            className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
          />
          <span>
            捕捉后自动建议标签
            <span className="mt-0.5 block text-label text-text-disabled">
            条目先落盘，建议随后以标签形式出现，点选才写入；需要本地 agent，失败会安静跳过。
           </span>
          </span>
        </label>
        {/*
          The unattended half (`ADR-0158`), and a switch of its own: a capture is
          something the user just did, while this spends their agent on its own
          initiative, three entries at a time, for as long as the window is open.
        */}
        <label className="mt-3 flex items-start gap-2 text-small text-text-secondary">
          <input
            type="checkbox"
            aria-label="空闲时慢慢补标签"
            checked={settings.quietSuggestions === true}
            onChange={(event) => {
              void updateSettings({ quietSuggestions: event.target.checked });
            }}
            className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
          />
          <span>
            空闲时慢慢补标签
            <span className="mt-0.5 block text-label text-text-disabled">
              窗口开着时，每半小时悄悄问一次本地 agent，把还没问过的条目一次补三条；问过的记在
              <code>.orgdown/suggestions.json</code>（保留 30 天），所以刷新、重开都还在。
              什么都不会写进文稿——建议只是芯片，点选才落笔。
            </span>
          </span>
        </label>
        </div>

        {/*
          The rules sit in the same section as the suggestion switch because they
          answer the same question — what may happen to a capture without being
          asked again — and they answer it differently: a suggestion is a model's
          guess that waits, a rule is the user's own condition that acts.
        */}
        <TagRulesSection />
      </section>

      {/*
        How much of each kind of suggestion to make (`F-IA-005` AC32). Beside
        the suggestion switches because it answers the same question — what this
        application may bring up without being asked — and because "none of
        these" belongs where the rest of them are set.
      */}
      <InsightsSection />

      {/*
        The templates this workspace holds (`F-OE-011` US-OE-011.2). Beside the
        suggestion settings because it answers the same kind of question — what
        this application may put in front of you, and what it may write for you.
      */}
      <TemplatesSection />

      {/*
        Capture context is the one place OrgDown reads something the user did
        not type here, so it is off until asked for, and the copy says what it
        does rather than reassuring in the abstract (`F-CI-004.5`).
      */}
      <section data-settings-surface="capture" className={PAGE_SETTINGS_SECTION_CLASS}>
        <h3 className="px-1 text-label font-medium text-text-secondary">捕获</h3>
        {/*
          The shell's chords are editable here (`F-CI-004`): they used to live in
          a JSON file, which is a settings screen for a format rather than for a
          person. Recording rather than typing, because the spelling belongs to
          Electron and the user is thinking in keys.
        */}
        <CaptureChordRow
          label="捕捉（空白）"
          detail="从零开始记一条，不推断任何东西。"
          chord={shortcuts.blank}
          takenBy={shortcuts.context}
          onRecord={(blank) => {
            void updateSettings({ captureShortcuts: { ...shortcuts, blank } });
          }}
        />
        <CaptureChordRow
          label="捕捉（带上正在用的应用）"
          detail="记一条，并写下当时在用的应用与窗口 —— 前提是这台机器允许读它们。"
          chord={shortcuts.context}
          takenBy={shortcuts.blank}
          onRecord={(context) => {
            void updateSettings({ captureShortcuts: { ...shortcuts, context } });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-disabled">
          这两组键由<strong className="font-medium text-text-secondary">桌面客户端</strong>
          注册给系统，所以浏览器里按不到、也改不生效；应用内的 ⌘⇧I 与 ⌘⇧S 由页面自己处理，不受这里影响。
          改完不用重启，客户端会在一两秒内重新注册。
        </p>
        {/*
          Org's `org-deadline-warning-days` (`F-TPM-001`): how many days ahead a
          promise on the list starts saying how close it is. A number rather than
          a switch, because "two weeks" and "three days" are both right answers to
          different people, and `0` is how somebody asks for dates and nothing else.
        */}
        <Segmented
          label="截止日提前提醒"
          options={WARNING_DAY_OPTIONS}
          value={String(warningDays)}
          onChange={(value) => {
            void updateSettings({ deadlineWarningDays: Number(value) });
          }}
        />
        <p className="mt-2 px-1 text-label text-text-secondary">
          清单里距离截止日还有这么久的任务会写成「还有 N 天」，按 Org 的
          <span className="font-mono text-label"> org-deadline-warning-days </span>
          来；选「不提醒」就只有日期。
        </p>
        <div className={`${PAGE_SETTINGS_GROUP_CLASS} mt-2`}>
          <div className={`${PAGE_SETTINGS_ROW_CLASS} px-1`}>
            <label className="flex items-start gap-2 text-small text-text-secondary">
              <input
                type="checkbox"
                aria-label="到期时说一声"
                checked={settings.remindDueItems !== false}
                onChange={(event) => {
                  void updateSettings({ remindDueItems: event.target.checked });
                }}
                className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
              />
              <span>
                到期时说一声
                <span className="mt-0.5 block text-label text-text-disabled">
                  今天到期的截止日、以及十分钟内要开始的日程，会在窗口右下角出现一行。只看时间戳，不落盘、不发系统通知；
                  关掉应用就不再提醒，这条开关是让你安静下来的那个。
                </span>
              </span>
            </label>
          </div>
          <div className={`${PAGE_SETTINGS_ROW_CLASS} px-1`}>
            <label className="flex items-start gap-2 text-small text-text-secondary">
              <input
                type="checkbox"
                aria-label="允许上下文捕捉读取剪贴板"
                checked={settings.clipboardCapture === true}
                onChange={(event) => {
                  void updateSettings({ clipboardCapture: event.target.checked });
                }}
                className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
              />
              <span>
                捕捉时带上剪贴板
                <span className="mt-0.5 block text-label text-text-disabled">
                  开启后，按下「捕捉选中的内容」而当前没有选中文字时，会把剪贴板里的内容预填进捕捉框，并在框里标明它来自剪贴板。
                  剪贴板只在那一刻读取，不做后台监听，也不保存历史；内容要你确认提交才会写入。
                </span>
              </span>
            </label>
          </div>
          {/*
            The machine's own record (`ADR-0152`). It sits beside the clipboard
            switch because both answer "what may this application look at", and
            because the sentence that matters for this one — whether anything is
            being recorded right now — has to be readable from the switch itself,
            not from a file the user would have to go and open.
          */}
          <div className={`${PAGE_SETTINGS_ROW_CLASS} px-1`}>
            <label className="flex items-start gap-2 text-small text-text-secondary">
              <input
                type="checkbox"
                aria-label="记录我在用的应用"
                checked={settings.activityCapture === true}
                onChange={(event) => {
                  void updateSettings({ activityCapture: event.target.checked });
                }}
                className="mt-1 h-3.5 w-3.5 cursor-pointer accent-brand-primary"
              />
              <span>
                记录我在用的应用（只在桌面应用里）
                <span className="mt-0.5 block text-label text-text-disabled">
                  开启后，桌面应用开着时每分钟看一眼「最前面的应用」：只记应用身份，平台的拒绝清单照样生效；
                  不记窗口里有什么、不记按键、不截图。原始记录放在工作区旁的 <code>.orgdown/activity/</code>
                  （保留 30 天），<strong>只有你在计时记录里确认过的时段才会写进文件</strong>。关掉就立刻停止。
                </span>
              </span>
            </label>
            <p className="mt-1.5 text-label text-text-disabled" role="status" data-activity-status>
              {activityStatus}
            </p>
          </div>
        </div>
        </section>

      {/*
        Clipping is a capture that comes from outside the window (`ADR-0249`),
        so it lives with the other capture settings — and beside the plugin
        section, because both are about something outside the application
        reaching in.
      */}
      <ClipSection />

      {/*
        Plugins last: they are the part of a workspace that is *programs*
        (`ADR-0003`), and the switch above them is about trust rather than about
        taste. A user who never installs one sees one sentence saying where they
        would go.
      */}
      <PluginsSection />

      <div className="mt-8 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-brand-primary px-6 py-2 text-small font-semibold text-white"
        >
          完成
        </button>
      </div>
    </Modal>
  );
};

export default JournalSettingsDialog;
