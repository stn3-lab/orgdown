import { useEffect, useState, type ReactNode } from 'react';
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
import { describeRecordedDay, readRecordedActivity } from '@/shared/lib/activity/recorded-activity';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  exportPreviewAspect,
  exportPreviewHtml,
} from '@/features/journal-export/model/export-preview';
import { contributedThemesOf } from '@/features/journal-export/model/contributed-themes';
import {
  appPluginStore,
  usePluginStore,
} from '@/features/plugins/store/plugin-store';
import { DEFAULT_DEADLINE_WARNING_DAYS } from '@/shared/lib/settings/deadline-warning';
import { DEFAULT_EDITOR_MODE, type EditorMode } from '@/shared/lib/settings/editor-mode';
import { DEFAULT_PREVIEW_MODE, type PreviewMode } from '@/shared/lib/settings/preview-mode';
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
import { DEFAULT_INTERFACE_THEME, INTERFACE_THEMES } from '@/shared/theme/interface-theme';
import { DEFAULT_READING_WIDTH, type ReadingWidth } from '@/shared/lib/settings/reading-width';
import { DEFAULT_TEXT_SIZE, type TextSize } from '@/shared/lib/settings/text-size';
import type { ChatPlacement } from '@/shared/lib/settings/workspace-settings';

const GRANULARITY_OPTIONS: readonly {
  readonly value: JournalGranularity;
  readonly label: string;
}[] = [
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

/**
 * The interface language this build ships (`ADR-0266`).
 *
 * One language means no chooser: the row states the fact, and the registry is
 * the place a second one would be added.
 */
const INTERFACE_THEME_NAME =
  INTERFACE_THEMES.find((theme) => theme.id === DEFAULT_INTERFACE_THEME)?.name ?? '薄雾';

/** How wide a document is drawn (`ADR-0059`), in the words the user reads. */
const READING_WIDTH_OPTIONS: readonly {
  readonly value: ReadingWidth;
  readonly label: string;
}[] = [
  { value: 'compact', label: '窄' },
  { value: 'comfortable', label: '默认' },
  { value: 'wide', label: '宽' },
];

/** How large a document's text is (`ADR-0059`). */
const TEXT_SIZE_OPTIONS: readonly {
  readonly value: TextSize;
  readonly label: string;
}[] = [
  { value: 'small', label: '小' },
  { value: 'default', label: '默认' },
  { value: 'large', label: '大' },
];

const GROUPING_OPTIONS: readonly {
  readonly value: 'day' | 'month';
  readonly label: string;
}[] = [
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
const EDITOR_MODE_OPTIONS: readonly {
  readonly value: EditorMode;
  readonly label: string;
}[] = [
  { value: 'live', label: '实时预览' },
  { value: 'source', label: '源码' },
];

/**
 * How an embedded video is drawn before anybody asks for it (`F-OE-006` AC9),
 * in the user's words: what it costs is a request to the video site.
 */
const PREVIEW_MODE_OPTIONS: readonly {
  readonly value: PreviewMode;
  readonly label: string;
}[] = [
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
const REVIEW_WEEKDAYS: readonly {
  readonly value: number;
  readonly label: string;
}[] = [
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

/**
 * The head of one settings section (`ADR-0279`).
 *
 * A section used to begin with a 13px label, the same size as the names of its
 * rows; nothing said that one subject had ended and another begun. The head is
 * a chapter title — a reading-face line and one sentence saying what the
 * section decides.
 *
 * Its size is `text-section`, not the page title's: a chapter named at the
 * page's own size stops being a chapter (`ADR-0279`).
 *
 * @param props - The section's name and the sentence under it.
 * @returns The rendered head.
 */
const SectionHead = ({ title, note }: { readonly title: string; readonly note: string }) => (
  <div className="mb-1">
    <h2 className="font-content-serif text-section font-medium tracking-[-0.01em] text-text-primary">
      {title}
    </h2>
    <p className="mt-1.5 text-label text-text-secondary">{note}</p>
  </div>
);

/**
 * One decision, with its name and its control on the same line (`ADR-0279`).
 *
 * The prototype's grammar: the words on the left, the thing you press on the
 * right, a hairline between one decision and the next. It replaces a stack of
 * full-width controls, where the name of a setting and the setting itself were
 * separated by a paragraph and a horizontal scan.
 *
 * Below `sm` the two halves stack: there is no right-hand column to put a
 * control in when the window is a phone.
 *
 * @param props - The row's name, its one-line note, and the control.
 * @returns The rendered row.
 */
const SettingRow = ({
  title,
  note,
  children,
}: {
  readonly title: string;
  readonly note?: ReactNode;
  readonly children: ReactNode;
}) => (
  <div className="flex flex-col gap-2.5 border-b border-border-subtle py-[18px] last:border-b-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-7">
    <div className="min-w-0 sm:max-w-[34rem]">
      <p className="text-ui font-medium text-text-soft">{title}</p>
      {note !== undefined && <p className="mt-1 text-caption text-text-secondary">{note}</p>}
    </div>
    <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[320px] sm:justify-end">
      {children}
    </div>
  </div>
);

/** One option of a {@link ChoiceGroup}. */
interface Choice {
  /** What is written to the workspace. */
  readonly value: string;
  /** What the option is called. */
  readonly label: string;
  /** An optional line under the name, for choices that need one. */
  readonly note?: string;
}

/**
 * A short list of answers, drawn as compact pills (`ADR-0279`).
 *
 * Not a segmented bar: a segmented control stretches to the width of its
 * container, which on a wide settings panel draws a three-metre underline for a
 * two-word choice. The pills keep their own width and sit in the row's value
 * column, where the decision is.
 *
 * @param props - The group's name, its options, and the chosen value.
 * @returns The rendered group.
 */
const ChoiceGroup = ({
  label,
  options,
  value,
  onChange,
  vertical = false,
}: {
  readonly label: string;
  readonly options: readonly Choice[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Stack full-width options, for choices that carry a sentence each. */
  readonly vertical?: boolean;
}) => (
  <div
    role="group"
    aria-label={label}
    className={
      vertical ? 'flex w-full flex-col gap-1 sm:w-[260px]' : 'flex flex-wrap gap-1 sm:justify-end'
    }
  >
    {options.map((option) => {
      const chosen = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={chosen}
          onClick={() => onChange(option.value)}
          className={`rounded-[8px] border px-2.5 py-1.5 text-left text-caption transition-colors ${
            chosen
              ? 'border-border-default bg-bg-active-pill text-text-primary'
              : 'border-border-subtle text-text-secondary hover:border-border-default hover:text-text-primary'
          }`}
        >
          <span className={chosen ? 'block font-medium' : 'block'}>{option.label}</span>
          {option.note !== undefined && (
            <span className="mt-0.5 block text-text-disabled">{option.note}</span>
          )}
        </button>
      );
    })}
  </div>
);

/**
 * A switch, with its state written beside it (`ADR-0279`).
 *
 * The settings page used to draw every boolean as a checkbox with the name and
 * a paragraph under it — a writing surface for a decision that has two answers.
 * A switch says "this is a state of the workspace", and the state is said in
 * words as well as drawn, so the row reads without the reader decoding a track.
 *
 * @param props - The switch's accessible name and current state.
 * @returns The rendered switch.
 */
const SettingSwitch = ({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2 py-1.5 text-caption text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
  >
    <span
      aria-hidden="true"
      className={`relative block h-[17px] w-[30px] rounded-full border transition-colors ${
        checked ? 'border-brand-primary bg-brand-primary/20' : 'border-border-default bg-bg-subtle'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 size-[11px] rounded-full transition-transform ${
          checked ? 'translate-x-[13px] bg-brand-primary' : 'bg-text-disabled'
        }`}
      />
    </span>
    <span>{checked ? '已开启' : '已关闭'}</span>
  </button>
);

/** The quiet button that opens a folder or rebuilds something. */
const VALUE_BUTTON_CLASS =
  'inline-flex h-8 items-center rounded-[8px] border border-border-default px-3 text-label text-text-primary transition-colors hover:bg-bg-ui';

/** A path or identifier, drawn as what it is rather than as prose. */
const ValueCode = ({ children }: { readonly children: ReactNode }) => (
  <code className="break-all font-mono text-caption text-text-secondary">{children}</code>
);

/**
 * Where the workspace lives (`ADR-0007`, `ADR-0180`).
 *
 * The section says the folder, the directory inside it, and the one act that
 * takes the whole workspace out as its own files. It does not offer to open a
 * folder it cannot open from the renderer, or to rebuild an index this build
 * does not keep.
 *
 * @param props - The workspace export, which downloads the archive.
 * @returns The rendered section.
 */
const WorkspaceSection = ({
  onExport,
}: {
  readonly onExport: SettingsSurfaceProps['onExport'];
}) => {
  const { storage, isSovereign, canConnectDirectory, connectDirectory } = useWorkspace();
  const [isConnecting, setIsConnecting] = useState(false);
  const [exported, setExported] = useState<{
    readonly files: number;
    readonly unreadable: readonly string[];
  } | null>(null);

  return (
    <section id="settings-workspace" data-settings-surface="storage">
      <SectionHead title="工作区" note="文件在哪里，OrgDown 能看什么。不会上传。" />
      <div>
        <SettingRow
          title="文件夹"
          note={
            isSovereign
              ? '所有随记、文稿和附件都在这里；OrgDown 之外也能打开。'
              : '数据目前只保存在浏览器里，清理站点数据时可能一并删除。'
          }
        >
          <ValueCode>{isSovereign ? storage.label : '浏览器存储'}</ValueCode>
          {!isSovereign && canConnectDirectory && (
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => {
                setIsConnecting(true);
                void connectDirectory().finally(() => setIsConnecting(false));
              }}
              className={VALUE_BUTTON_CLASS}
            >
              {isConnecting ? '选择中…' : '选择本地文件夹'}
            </button>
          )}
        </SettingRow>
        <SettingRow
          title="随记目录"
          note={
            isSovereign
              ? 'Org 文件按记录周期写在这里，UTF-8 编码。'
              : '连接本地文件夹后，内容会按原来的路径写进来。'
          }
        >
          <ValueCode>{JOURNAL_DIRECTORY}/</ValueCode>
        </SettingRow>
        <SettingRow title="导出" note="按原来的路径打成一个压缩包；不改动原文件。">
          <button
            type="button"
            onClick={() => {
              void onExport().then(setExported);
            }}
            className={VALUE_BUTTON_CLASS}
          >
            导出全部
          </button>
        </SettingRow>
      </div>

      {/*
        The other folders this installation has worked in (`ADR-0252`). Only the
        shell has more than one — a browser's folder never becomes a path — and
        the component decides that for itself.
      */}
      <WorkspaceSwitcher />

      {/*
        The button promises everything, so it has to say what "everything" was —
        and a file that could not be read is exactly what an export must not lose
        quietly (`ADR-0180`).
      */}
      {exported !== null && (
        <p role="status" className="mt-3 text-caption text-text-disabled">
          {exported.files === 0
            ? '这个工作区还没有可导出的文件。'
            : `已导出 ${exported.files} 个文件（一个压缩包：notes/ 与 journal/ 的原文件）。`}
          {exported.unreadable.length > 0 &&
            ` 有 ${exported.unreadable.length} 个文件读不到，没有放进压缩包：${exported.unreadable
              .slice(0, 3)
              .join('、')}${exported.unreadable.length > 3 ? ' 等' : ''}。`}
        </p>
      )}
    </section>
  );
};

/**
 * How the application looks and reads (`ADR-0059`, `ADR-0044`, `ADR-0257`).
 *
 * Every decision is a row: the name and one line of consequence on the left,
 * the choice on the right. The long paragraphs that used to sit under each
 * control are gone; what a reader needs to know before choosing is the note,
 * and the rest is the manual's job.
 *
 * @returns The rendered section.
 */
const AppearanceSection = () => {
  const { settings, updateSettings } = useWorkspace();

  return (
    <section id="settings-appearance" data-settings-surface="appearance">
      <SectionHead title="外观" note="明暗、正文宽度和字号。不会改变文件。" />
      <div>
        <SettingRow title="明暗" note="跟随系统会随设备切换；选择保存在这个工作区里。">
          <ChoiceGroup
            label="明暗"
            options={APPEARANCE_OPTIONS}
            value={settings.appearance ?? 'system'}
            onChange={(appearance) => {
              void updateSettings({ appearance: appearance as AppearancePreference });
            }}
          />
        </SettingRow>

        {/* One language ships, so the row states it rather than offering a chooser with nothing to choose (`ADR-0266`). */}
        <SettingRow title="界面主题" note="主题决定材质、圆角与排版密度；明暗选择独立生效。">
          <span className="text-ui text-text-primary">{INTERFACE_THEME_NAME}</span>
        </SettingRow>

        <SettingRow title="正文行宽" note="只影响随记与文稿的阅读面；网格和看板按各自布局取宽。">
          <ChoiceGroup
            label="正文行宽"
            options={READING_WIDTH_OPTIONS}
            value={settings.readingWidth ?? DEFAULT_READING_WIDTH}
            onChange={(readingWidth) => {
              void updateSettings({ readingWidth: readingWidth as ReadingWidth });
            }}
          />
        </SettingRow>

        <SettingRow title="正文字号" note="阅读面与编辑器一起变；界面与元数据不变。">
          <ChoiceGroup
            label="正文字号"
            options={TEXT_SIZE_OPTIONS}
            value={settings.textSize ?? DEFAULT_TEXT_SIZE}
            onChange={(textSize) => {
              void updateSettings({ textSize: textSize as TextSize });
            }}
          />
        </SettingRow>

        <SettingRow title="随记分组" note="只改变阅读时的分区与折叠单位，文件布局不变。">
          <ChoiceGroup
            label="随记分组"
            options={GROUPING_OPTIONS}
            value={settings.groupEntriesBy ?? 'day'}
            onChange={(groupEntriesBy) => {
              void updateSettings({ groupEntriesBy: groupEntriesBy as 'day' | 'month' });
            }}
          />
        </SettingRow>

        <SettingRow
          title="编辑模式"
          note="实时预览把字画成写好的样子，语法在光标处回来；源码始终显示全部字符。"
        >
          <ChoiceGroup
            label="编辑模式"
            options={EDITOR_MODE_OPTIONS}
            value={settings.editorMode ?? DEFAULT_EDITOR_MODE}
            onChange={(editorMode) => {
              void updateSettings({ editorMode: editorMode as EditorMode });
            }}
          />
        </SettingRow>

        {/*
          The second half of the same question (`ADR-0257`): the mode decides how
          much of the *file* is on screen, and this decides whether the things a
          line carries are drawn as what they mean. Off by default, because a
          value is information rather than punctuation.
        */}
        <SettingRow
          title="把值画成形状"
          note="TODO、[#A]、标签、时间戳、计划行与属性抽屉按意思画出来；只在实时预览下生效。"
        >
          <SettingSwitch
            label="把值画成形状"
            checked={settings.renderValues === true}
            onChange={(checked) => {
              void updateSettings({ renderValues: checked });
            }}
          />
        </SettingRow>

        {/*
          How a video is drawn before anybody asks for it (`F-OE-006` AC9). The
          card is the default because this application is local-first.
        */}
        <SettingRow title="视频预览" note="卡片先给播放按钮，按下才请求视频站点；常驻一打开就请求。">
          <ChoiceGroup
            label="视频预览"
            options={PREVIEW_MODE_OPTIONS}
            value={settings.previewMode ?? DEFAULT_PREVIEW_MODE}
            onChange={(previewMode) => {
              void updateSettings({ previewMode: previewMode as PreviewMode });
            }}
          />
        </SettingRow>

        {/*
          The review is the one thing in the journal nobody remembers to do
          (`F-LR-003`): a day and an hour, off by default.
        */}
        <SettingRow
          title="回顾提醒"
          note="到点后窗口里出现一句提醒，点一下打开那一周的回顾；任务完成一周后也会提醒。"
        >
          <select
            aria-label="回顾提醒的星期"
            value={
              settings.reviewReminder === null || settings.reviewReminder === undefined
                ? 'off'
                : `${settings.reviewReminder.weekday}`
            }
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
            className="h-8 rounded-[8px] border border-border-subtle bg-transparent px-2 text-caption text-text-primary"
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
            className="h-8 rounded-[8px] border border-border-subtle bg-transparent px-2 text-caption text-text-primary disabled:opacity-50"
          >
            {REVIEW_HOURS.map((hour) => (
              <option key={hour} value={hour}>{`${hour}:00`}</option>
            ))}
          </select>
        </SettingRow>

        <SettingRow title="对话" note="停靠时任何页面都能用 ⌘I 唤出；关掉就不再占用窗口。">
          <ChoiceGroup
            label="对话"
            options={CHAT_PLACEMENT_OPTIONS}
            value={settings.chatPlacement ?? 'dock'}
            onChange={(chatPlacement) => {
              void updateSettings({ chatPlacement: chatPlacement as ChatPlacement });
            }}
          />
        </SettingRow>
      </div>
    </section>
  );
};

/**
 * How a document leaves the application (`F-OI-002`).
 *
 * The choices are rows like every other setting, and the preview below them is
 * the export itself — the same renderer, the same layout object — so a choice
 * cannot be adjustable and invisible at once.
 *
 * @returns The rendered section.
 */
const ExportSection = () => {
  const { settings, updateSettings } = useWorkspace();
  const { plugins } = usePluginStore();
  const contributedThemes = contributedThemesOf(plugins);
  const layout: ExportLayout = settings.exportLayout ?? DEFAULT_EXPORT_LAYOUT;

  /*
   * A plugin may contribute a theme, and the row offers it — so opening this
   * section reads the list again, like opening the plugin section does: a
   * plugin dropped into the folder while the application runs should be
   * choosable here without a reload.
   */
  useEffect(() => {
    void appPluginStore.refresh({ force: true });
  }, []);

  return (
    <section id="settings-export" data-settings-surface="export">
      <SectionHead title="数据与导出" note="纸张、版式和预览。不改动原文件。" />
      <div>
        <SettingRow title="导出主题" note="HTML、Word 与 PDF 共用这一套版式。">
          <ChoiceGroup
            label="导出主题"
            options={[
              ...labelled(EXPORT_THEMES, THEME_LABELS),
              /*
               * A theme a plugin contributed, with the plugin's name on it: a
               * name a user cannot trace back is a name they cannot decide
               * about (`ADR-0160`).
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
        </SettingRow>
        <SettingRow title="纸张" note="纸张与页边距会写进文件；别人打印时是同样的页面。">
          <ChoiceGroup
            label="纸张"
            options={labelled(PAGE_SIZES, PAGE_LABELS)}
            value={layout.page}
            onChange={(page) => {
              void updateSettings({
                exportLayout: { ...layout, page: page as ExportLayout['page'] },
              });
            }}
          />
        </SettingRow>
        <SettingRow title="方向" note="打印一律黑白，不跟随深色主题。">
          <ChoiceGroup
            label="方向"
            options={labelled(PAGE_ORIENTATIONS, ORIENTATION_LABELS)}
            value={layout.orientation}
            onChange={(orientation) => {
              void updateSettings({
                exportLayout: {
                  ...layout,
                  orientation: orientation as ExportLayout['orientation'],
                },
              });
            }}
          />
        </SettingRow>
        <SettingRow title="页边距">
          <ChoiceGroup
            label="页边距"
            options={labelled(PAGE_MARGINS, MARGIN_LABELS)}
            value={layout.margin}
            onChange={(margin) => {
              void updateSettings({
                exportLayout: { ...layout, margin: margin as ExportLayout['margin'] },
              });
            }}
          />
        </SettingRow>
        <SettingRow title="字号">
          <ChoiceGroup
            label="字号"
            options={labelled(EXPORT_TEXT_SIZES, TEXT_SIZE_LABELS)}
            value={layout.textSize}
            onChange={(textSize) => {
              void updateSettings({
                exportLayout: { ...layout, textSize: textSize as ExportLayout['textSize'] },
              });
            }}
          />
        </SettingRow>
      </div>

      {/*
        The preview is the export (`F-OI-002` US-OI-002.5): the same renderer,
        the same layout object, a sample holding one of each thing the choices
        affect.
      */}
      <div className="mt-5">
        <p className="text-ui font-medium text-text-primary">预览</p>
        <iframe
          title="导出预览"
          srcDoc={exportPreviewHtml(layout, contributedThemes)}
          // No scripts, no forms, no navigation: the export is a document, and
          // the frame says so rather than trusting what it is given.
          sandbox=""
          // The paper's own proportions, centred: a page is a shape.
          style={{ aspectRatio: exportPreviewAspect(layout) }}
          className="mt-2 max-h-[26rem] w-full max-w-[19rem] rounded-[8px] border border-border-default bg-bg-content"
        />
        <p className="mt-2 text-caption text-text-disabled">
          示例内容，用来看纸张、页边距、字号与主题；导出你自己的文稿时是同一套排版。
        </p>
      </div>
    </section>
  );
};

/**
 * Which file a new day goes into (`F-OE-001`).
 *
 * @returns The rendered section.
 */
const JournalSection = () => {
  const { settings, updateSettings } = useWorkspace();

  return (
    <section id="settings-journal" data-settings-surface="journal-period">
      <SectionHead title="记录周期" note="新的一天写进哪个文件；已有的文件不会被移动。" />
      <div>
        <SettingRow title="文件周期" note="只影响之后写入的位置；已有文件不会被移动或改写。">
          <select
            id="journal-period"
            aria-label="文件周期"
            value={settings.journalGranularity}
            onChange={(event) => {
              void updateSettings({
                journalGranularity: event.target.value as JournalGranularity,
              });
            }}
            className="h-8 rounded-[8px] border border-border-subtle bg-transparent px-2 text-caption text-text-primary"
          >
            {GRANULARITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </SettingRow>
      </div>
    </section>
  );
};

/**
 * Which agent answers, and what it may do without being asked
 * (`ADR-0158`, `F-IA-002`).
 *
 * @returns The rendered section.
 */
const IntelligenceSection = () => {
  const { settings, updateSettings } = useWorkspace();
  // One bridge for the life of the section: rebuilding it per render would
  // re-detect the agents on every keystroke.
  const [bridge] = useState(() => createAgentBridge(clientEnv.apiBaseUrl));
  /*
   * Detection runs when the section is opened rather than at startup: installing
   * an agent is something the user does in a terminal, and opening settings
   * again should notice it without a reload.
   */
  const catalogue = useRequest(async () => bridge.list(), {
    // The failure is shown in this section, where the user can act on it; a
    // second copy in the console is noise.
    onError: () => undefined,
  });
  const agents = catalogue.data?.agents ?? [];
  const availableAgents = agents.filter((agent) => agent.available);
  const isDetecting = catalogue.data === undefined && catalogue.error === undefined;

  return (
    <section id="settings-intelligence" data-settings-surface="intelligence">
      <SectionHead title="智能" note="本地 agent 能看什么，什么时候写入。" />
      <div>
        <SettingRow
          title="本地 agent"
          note={
            isDetecting
              ? '正在检测本地 agent…'
              : catalogue.error !== undefined
                ? '连接不上本地 agent 桥接。AI 功能由它调用你已安装的 agent；在终端运行 pnpm --filter @orgdown/api dev 启动它，OrgDown 不保存任何密钥。'
                : availableAgents.length === 0
                  ? '未检测到可用的本地 agent。安装并登录任一受支持的 CLI（Codex CLI、Claude Code、Gemini CLI 等）后即可使用；OrgDown 不直接调用模型，也不保存密钥。'
                  : 'Prompt 交给这个 agent 执行，用你已登录的账号；OrgDown 不接触模型凭证。'
          }
        >
          {!isDetecting && catalogue.error === undefined && availableAgents.length > 0 && (
            <select
              id="preferred-agent"
              aria-label="使用的本地 agent"
              value={settings.preferredAgent ?? ''}
              onChange={(event) => {
                const chosen = event.target.value;
                void updateSettings({
                  preferredAgent: chosen === '' ? null : chosen,
                });
              }}
              className="h-8 max-w-[200px] rounded-[8px] border border-border-subtle bg-transparent px-2 text-caption text-text-primary"
            >
              <option value="">自动（由桥接选择）</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id} disabled={!agent.available}>
                  {agent.available ? agent.label : `${agent.label}（未安装）`}
                </option>
              ))}
            </select>
          )}
        </SettingRow>

        {/*
          A preference, not a status: it stays visible whether or not an agent is
          installed right now, because the answer to "do I want this?" does not
          depend on today's machine (`ADR-0158`).
        */}
        <SettingRow
          title="捕捉后自动建议标签"
          note="条目先落盘，建议随后以芯片出现，点选才写入；失败会安静跳过。"
        >
          <SettingSwitch
            label="捕捉后自动建议标签"
            checked={settings.suggestTagsOnCapture === true}
            onChange={(checked) => {
              void updateSettings({ suggestTagsOnCapture: checked });
            }}
          />
        </SettingRow>

        {/*
          The unattended half, and a switch of its own: a capture is something
          the user just did, while this spends their agent on its own initiative,
          three entries at a time, for as long as the window is open.
        */}
        <SettingRow
          title="空闲时慢慢补标签"
          note="窗口开着时每半小时补三条；问过的记在 .orgdown/suggestions.json（保留 30 天）。建议只是芯片，点选才落笔。"
        >
          <SettingSwitch
            label="空闲时慢慢补标签"
            checked={settings.quietSuggestions === true}
            onChange={(checked) => {
              void updateSettings({ quietSuggestions: checked });
            }}
          />
        </SettingRow>
      </div>

      {/*
        The rules sit in the same section as the suggestion switch because they
        answer the same question — what may happen to a capture without being
        asked again — and they answer it differently: a suggestion is a model's
        guess that waits, a rule is the user's own condition that acts.
      */}
      <TagRulesSection />

      {/* How much of each kind of suggestion to make (`F-IA-005` AC32). */}
      <InsightsSection />

      {/* The templates this workspace holds (`F-OE-011` US-OE-011.2). */}
      <TemplatesSection />
    </section>
  );
};

/**
 * What this machine may read, and what the keys are (`F-CI-004`).
 *
 * @returns The rendered section.
 */
const CaptureSection = () => {
  const { storage, settings, updateSettings } = useWorkspace();
  const shortcuts: CaptureShortcuts = settings.captureShortcuts ?? DEFAULT_CAPTURE_SHORTCUTS;
  const warningDays = settings.deadlineWarningDays ?? DEFAULT_DEADLINE_WARNING_DAYS;
  /*
   * What the machine has recorded today, read from the record itself rather than
   * promised: this is the one switch whose effect happens while nobody is
   * looking, and "it is on" says nothing about whether anything landed.
   */
  const { data: recordedDay } = useRequest(
    async () =>
      readRecordedActivity(storage, {
        day: toLocalDay(new Date()),
        now: new Date(),
      }),
    { refreshDeps: [storage, settings.activityCapture] },
  );
  const activityStatus = describeRecordedDay(recordedDay ?? { recorded: false, segments: [] }, {
    enabled: settings.activityCapture === true,
  });

  return (
    <section id="settings-capture" data-settings-surface="capture">
      <SectionHead title="采集" note="随手把外面的东西记进来；不抢占其他应用的快捷键。" />
      <div>
        {/*
          The shell's chords are editable here (`F-CI-004`): recording rather than
          typing, because the spelling belongs to Electron and the user is
          thinking in keys.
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
          detail="记一条，并写下当时在用的应用与窗口——前提是这台机器允许读它们。"
          chord={shortcuts.context}
          takenBy={shortcuts.blank}
          onRecord={(context) => {
            void updateSettings({
              captureShortcuts: { ...shortcuts, context },
            });
          }}
        />

        {/*
          Org's `org-deadline-warning-days` (`F-TPM-001`): how many days ahead a
          promise on the list starts saying how close it is.
        */}
        <SettingRow
          title="截止日提前提醒"
          note="距离截止日还有这么久的任务会写成「还有 N 天」；选「不提醒」就只有日期。"
        >
          <ChoiceGroup
            label="截止日提前提醒"
            options={WARNING_DAY_OPTIONS.map((option) => ({ ...option }))}
            value={String(warningDays)}
            onChange={(value) => {
              void updateSettings({ deadlineWarningDays: Number(value) });
            }}
          />
        </SettingRow>

        <SettingRow title="到期时说一声" note="今天到期的截止日、十分钟内开始的日程，在窗口右下角出现一行。">
          <SettingSwitch
            label="到期时说一声"
            checked={settings.remindDueItems !== false}
            onChange={(checked) => {
              void updateSettings({ remindDueItems: checked });
            }}
          />
        </SettingRow>

        <SettingRow
          title="捕捉时带上剪贴板"
          note="没有选中文字时，把剪贴板内容预填进捕捉框；只在那一刻读取，不监听、不留历史。"
        >
          <SettingSwitch
            label="允许上下文捕捉读取剪贴板"
            checked={settings.clipboardCapture === true}
            onChange={(checked) => {
              void updateSettings({ clipboardCapture: checked });
            }}
          />
        </SettingRow>

        {/*
          The machine's own record (`ADR-0152`): whether anything is being
          recorded right now has to be readable from the switch itself.
        */}
        <SettingRow
          title="记录我在用的应用"
          note="桌面应用开着时每分钟看一眼最前面的应用；只记应用身份，不记窗口、按键或截图。只有你在计时记录里确认过的时段才会写进文件。"
        >
          <SettingSwitch
            label="记录我在用的应用"
            checked={settings.activityCapture === true}
            onChange={(checked) => {
              void updateSettings({ activityCapture: checked });
            }}
          />
        </SettingRow>
        <p className="text-caption text-text-disabled" role="status" data-activity-status>
          {activityStatus}
        </p>
      </div>

      {/*
        Clipping is a capture that comes from outside the window (`ADR-0249`),
        so it lives with the other capture settings.
      */}
      <ClipSection />
    </section>
  );
};

interface SettingsSurfaceProps {
  /** The section the page is showing (`ADR-0279`). */
  readonly section: string;
  /**
   * Downloads the workspace as a zip of its own files (`ADR-0180`).
   *
   * @returns How many files went in, and which could not be read.
   */
  readonly onExport: () => Promise<{
    readonly files: number;
    readonly unreadable: readonly string[];
  }>;
}

/**
 * Workspace settings, kept out of the reading surface.
 *
 * Storage notices and period options used to sit in banners above the journal;
 * moving them here means the page is content, and configuration is something
 * the user opens deliberately.
 *
 * The surface draws **one section** (`ADR-0279`): the page's margin chooses
 * which, and the address carries the choice. A settings page is a short list of
 * subjects, and reading one should not mean scrolling past the other seven.
 *
 * @param props - The section to draw and the workspace export.
 * @returns The rendered settings content.
 */
const SettingsSurface = ({ section, onExport }: SettingsSurfaceProps) => (
  <div data-settings-page>
    {section === 'settings-workspace' && <WorkspaceSection onExport={onExport} />}
    {section === 'settings-appearance' && <AppearanceSection />}
    {section === 'settings-journal' && <JournalSection />}
    {section === 'settings-capture' && <CaptureSection />}
    {section === 'settings-intelligence' && <IntelligenceSection />}
    {section === 'settings-export' && <ExportSection />}
    {section === 'settings-transcriber' && (
      <div id="settings-transcriber">
        <SectionHead title="转写" note="录音的「转文字」跑在你本机的程序上；音频不出这台机器。" />
        <TranscriberSection />
      </div>
    )}
    {section === 'settings-plugins' && (
      <div id="settings-plugins">
        <SectionHead title="插件" note="插件是这台机器上的程序；启用是允许应用去问它，写入永远由应用落笔。" />
        <PluginsSection />
      </div>
    )}
  </div>
);

export default SettingsSurface;
