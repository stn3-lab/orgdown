import { useEffect, useState } from 'react';
import { useRequest } from 'ahooks';
import { FolderTree } from 'lucide-react';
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
import { useWorkspaceRevision } from '@/app/providers/use-workspace-repositories';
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
import { DEFAULT_EDITOR_MODE, type EditorMode } from '@/shared/lib/settings/editor-mode';
import { DEFAULT_PREVIEW_MODE, type PreviewMode } from '@/shared/lib/settings/preview-mode';
import {
  DEFAULT_SOURCE_FRAME_STYLE,
  type SourceFrameStyle,
} from '@/shared/lib/settings/source-frame-style';
import {
  DEFAULT_HEADING_INDENT,
  type HeadingIndent,
} from '@/shared/lib/settings/heading-indent';
import {
  ChoiceGroup,
  SectionHead,
  SettingRow,
  SettingSwitch,
  ValueCode,
  VALUE_BUTTON_CLASS,
} from '@/shared/components/settings';
import CaptureChordRow from './components/CaptureChordRow';
import HeadingIndentChoice from './components/HeadingIndentChoice';
import SourceFrameStyleChoice from './components/SourceFrameStyleChoice';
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
import {
  DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES,
  JOURNAL_MOMENT_WINDOW_OPTIONS,
} from '@/shared/lib/settings/journal-moment-window';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type ChatPlacement,
  type StartupPlacement,
} from '@/shared/lib/settings/workspace-settings';
import { readWorkspaceInventory } from './model/workspace-inventory';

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

const MOMENT_WINDOW_OPTIONS = JOURNAL_MOMENT_WINDOW_OPTIONS.map((minutes) => ({
  value: minutes,
  label: `${minutes} 分钟`,
}));

/** What the start address opens on (`ADR-0280`), in the words the user reads. */
const STARTUP_OPTIONS: readonly {
  readonly value: StartupPlacement;
  readonly label: string;
}[] = [
  { value: 'resume', label: '恢复上次的页面' },
  { value: 'journal', label: '进入随记' },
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
 * How the text is drawn while editing (`ADR-0044`, `ADR-0295`), in the user's
 * words.
 *
 * The first two names say how much of a document returns to source at the
 * caret; the last says what it is for: somebody who wants to see the whole file.
 */
const EDITOR_MODE_OPTIONS: readonly {
  readonly value: EditorMode;
  readonly label: string;
}[] = [
  { value: 'live', label: '实时预览' },
  { value: 'line', label: '按行预览' },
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
  const revision = useWorkspaceRevision();
  const [isConnecting, setIsConnecting] = useState(false);
  const [exported, setExported] = useState<{
    readonly files: number;
    readonly unreadable: readonly string[];
  } | null>(null);
  const inventory = useRequest(async () => readWorkspaceInventory(storage), {
    refreshDeps: [storage, revision],
  });
  const directories = [
    { path: 'notes/', value: inventory.data?.notes, label: '文稿' },
    { path: `${JOURNAL_DIRECTORY}/`, value: inventory.data?.journalFiles, label: '随记文件' },
    {
      path: `${JOURNAL_DIRECTORY}/attachments/`,
      value: inventory.data?.attachments,
      label: '附件',
    },
  ] as const;

  return (
    <section id="settings-workspace" data-settings-surface="storage">
      <SectionHead title="工作区" />
      <div className="grid gap-7 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
        {/*
          The directory ledger is the subject of the section: where the files
          are, and how many of each kind this workspace holds. It uses the left
          half rather than repeating three tall figures across an empty row.
        */}
        <div
          role="group"
          aria-label="工作区概况"
          className="self-start border-y border-border-subtle"
        >
          {directories.map((directory) => (
            <div
              key={directory.path}
              className="flex min-h-14 items-center justify-between gap-4 border-b border-border-subtle py-3 last:border-b-0"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FolderTree
                  size={15}
                  strokeWidth={1.6}
                  aria-hidden="true"
                  className="shrink-0 text-text-disabled"
                />
                <code className="truncate text-ui text-text-soft">{directory.path}</code>
              </div>
              <p className="flex shrink-0 items-baseline gap-1.5">
                <span className="text-h2-d font-medium tabular-nums text-text-primary">
                  {directory.value === undefined ? '—' : directory.value.toLocaleString('zh-CN')}
                </span>
                <span className="text-label text-text-secondary">{directory.label}</span>
              </p>
            </div>
          ))}
          {inventory.error !== undefined && (
            <p role="status" className="py-2 text-label text-functional-error">
              无法读取目录。
            </p>
          )}
        </div>

        <div className="min-w-0">
          <SettingRow
            title="位置"
            status={isSovereign ? undefined : '清理站点数据会删除。'}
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
                {isConnecting ? '选择中…' : '选择文件夹'}
              </button>
            )}
          </SettingRow>
          <SettingRow title="随记目录">
            <ValueCode>{JOURNAL_DIRECTORY}/</ValueCode>
          </SettingRow>
          <SettingRow title="导出">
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

          {/*
            The other folders this installation has worked in (`ADR-0252`). Only
            the shell can have more than one, and a single folder is not a list.
          */}
          <WorkspaceSwitcher />
        </div>
      </div>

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
 * Every decision is a row: the name on the left, the choice on the right.
 * Explanatory paragraphs do not live under controls; a control whose label and
 * state cannot carry the decision has the wrong shape.
 *
 * @returns The rendered section.
 */
/**
 * What the window opens on (`ADR-0280`).
 *
 * One row, because there is one decision: the place the application returns
 * to. The welcome screen is not a row — it is a first visit, not a setting —
 * and it stays reachable at `/welcome` for anyone who wants to check what the
 * workspace may touch.
 *
 * @returns The rendered section.
 */
const StartupSection = () => {
  const { settings, updateSettings } = useWorkspace();

  return (
    <section id="settings-startup" data-settings-surface="startup">
      <SectionHead title="启动" />
      <div>
        <SettingRow title="打开时">
          <ChoiceGroup
            label="打开时"
            options={STARTUP_OPTIONS}
            value={settings.startup ?? DEFAULT_WORKSPACE_SETTINGS.startup}
            onChange={(startup) => {
              void updateSettings({ startup: startup as StartupPlacement });
            }}
          />
        </SettingRow>
      </div>
    </section>
  );
};

const AppearanceSection = () => {
  const { settings, updateSettings } = useWorkspace();

  return (
    <section id="settings-appearance" data-settings-surface="appearance">
      <SectionHead title="外观" />
      <div>
        <SettingRow title="明暗">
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
        <SettingRow title="界面主题">
          <span className="text-ui text-text-primary">{INTERFACE_THEME_NAME}</span>
        </SettingRow>

        <SettingRow title="正文行宽">
          <ChoiceGroup
            label="正文行宽"
            options={READING_WIDTH_OPTIONS}
            value={settings.readingWidth ?? DEFAULT_READING_WIDTH}
            onChange={(readingWidth) => {
              void updateSettings({ readingWidth: readingWidth as ReadingWidth });
            }}
          />
        </SettingRow>

        <SettingRow title="正文字号">
          <ChoiceGroup
            label="正文字号"
            options={TEXT_SIZE_OPTIONS}
            value={settings.textSize ?? DEFAULT_TEXT_SIZE}
            onChange={(textSize) => {
              void updateSettings({ textSize: textSize as TextSize });
            }}
          />
        </SettingRow>

        <SettingRow title="随记分组">
          <ChoiceGroup
            label="随记分组"
            options={GROUPING_OPTIONS}
            value={settings.groupEntriesBy ?? 'day'}
            onChange={(groupEntriesBy) => {
              void updateSettings({ groupEntriesBy: groupEntriesBy as 'day' | 'month' });
            }}
          />
        </SettingRow>

        <SettingRow title="对话">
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
 * How Org source is written and drawn in the editor.
 *
 * Appearance owns the window and the reading page. This section owns the
 * editor's own grammar: how much source is visible, how folding is revealed,
 * how values are drawn and how expanded source ranges are framed.
 *
 * @returns The rendered section.
 */
const EditingSection = () => {
  const { settings, updateSettings } = useWorkspace();
  const editorMode = settings.editorMode ?? DEFAULT_EDITOR_MODE;

  return (
    <section id="settings-editing" data-settings-surface="editing">
      <SectionHead title="编辑" />
      <div>
        <SettingRow title="编辑模式">
          <ChoiceGroup
            label="编辑模式"
            options={EDITOR_MODE_OPTIONS}
            value={editorMode}
            onChange={(nextMode) => {
              void updateSettings({ editorMode: nextMode as EditorMode });
            }}
          />
        </SettingRow>

        <SettingRow title="显示折叠与拖拽边栏">
          <SettingSwitch
            label="显示折叠与拖拽边栏"
            checked={settings.showEditorGutter !== false}
            onChange={(checked) => {
              void updateSettings({ showEditorGutter: checked });
            }}
          />
        </SettingRow>

        {editorMode !== 'source' && (
          <SettingRow title="标题与正文缩进">
            <HeadingIndentChoice
              value={settings.headingIndent ?? DEFAULT_HEADING_INDENT}
              onChange={(headingIndent: HeadingIndent) => {
                void updateSettings({ headingIndent });
              }}
            />
          </SettingRow>
        )}

        {settings.showEditorGutter !== false && (
          <SettingRow title="常驻显示折叠条">
            <SettingSwitch
              label="常驻显示折叠条"
              checked={settings.alwaysShowFoldGutter === true}
              onChange={(checked) => {
                void updateSettings({ alwaysShowFoldGutter: checked });
              }}
            />
          </SettingRow>
        )}

        {/*
          Source mode has no drawn source ranges, so a frame preference would be
          a control with nothing on screen to change.
        */}
        {editorMode !== 'source' && (
          <SettingRow title="展开块边框">
            <SourceFrameStyleChoice
              value={settings.sourceFrameStyle ?? DEFAULT_SOURCE_FRAME_STYLE}
              onChange={(sourceFrameStyle: SourceFrameStyle) => {
                void updateSettings({ sourceFrameStyle });
              }}
            />
          </SettingRow>
        )}

        {/*
          The second half of the same question (`ADR-0257`): the mode decides how
          much of the *file* is on screen, and this decides whether the things a
          line carries are drawn as what they mean. Off by default, because a
          value is information rather than punctuation.
        */}
        <SettingRow title="把值画成形状">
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
        <SettingRow title="视频预览">
          <ChoiceGroup
            label="视频预览"
            options={PREVIEW_MODE_OPTIONS}
            value={settings.previewMode ?? DEFAULT_PREVIEW_MODE}
            onChange={(previewMode) => {
              void updateSettings({ previewMode: previewMode as PreviewMode });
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
      <SectionHead title="数据与导出" />
      <div>
        <SettingRow title="导出主题">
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
        <SettingRow title="纸张">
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
        <SettingRow title="方向">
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
      <SectionHead title="时间线" />
      <div>
        <SettingRow title="文件周期">
          <select
            id="journal-period"
            aria-label="文件周期"
            value={settings.journalGranularity}
            onChange={(event) => {
              void updateSettings({
                journalGranularity: event.target.value as JournalGranularity,
              });
            }}
            className="h-8 rounded-[8px] border border-border-subtle bg-transparent px-2 text-label text-text-primary"
          >
            {GRANULARITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow title="合并相近记录">
          <select
            id="journal-moment-window"
            aria-label="合并相近记录"
            value={
              settings.journalMomentWindowMinutes ??
              DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES
            }
            onChange={(event) => {
              void updateSettings({
                journalMomentWindowMinutes: Number(
                  event.target.value,
                ) as (typeof JOURNAL_MOMENT_WINDOW_OPTIONS)[number],
              });
            }}
            className="h-8 rounded-[8px] border border-border-subtle bg-transparent px-2 text-label text-text-primary"
          >
            {MOMENT_WINDOW_OPTIONS.map((option) => (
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
      <SectionHead title="智能" />
      <div>
        <SettingRow
          title="本地 agent"
          status={
            isDetecting
              ? '正在检测本地 agent…'
              : catalogue.error !== undefined
                ? '连接不上本地 agent 桥接。'
                : availableAgents.length === 0
                  ? '未检测到可用的本地 agent。'
                  : undefined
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
              className="h-8 max-w-[200px] rounded-[8px] border border-border-subtle bg-transparent px-2 text-label text-text-primary"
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
        <SettingRow title="捕捉后自动建议标签">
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
        <SettingRow title="空闲时慢慢补标签">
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
      <SectionHead title="采集" />
      <div>
        {/*
          The shell's chords are editable here (`F-CI-004`): recording rather than
          typing, because the spelling belongs to Electron and the user is
          thinking in keys.
        */}
        <CaptureChordRow
          label="捕捉（空白）"
          chord={shortcuts.blank}
          takenBy={shortcuts.context}
          onRecord={(blank) => {
            void updateSettings({ captureShortcuts: { ...shortcuts, blank } });
          }}
        />
        <CaptureChordRow
          label="捕捉（带上正在用的应用）"
          chord={shortcuts.context}
          takenBy={shortcuts.blank}
          onRecord={(context) => {
            void updateSettings({
              captureShortcuts: { ...shortcuts, context },
            });
          }}
        />

        <SettingRow title="捕捉时带上剪贴板">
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
        <SettingRow title="记录我在用的应用">
          <SettingSwitch
            label="记录我在用的应用"
            checked={settings.activityCapture === true}
            onChange={(checked) => {
              void updateSettings({ activityCapture: checked });
            }}
          />
        </SettingRow>
        {settings.activityCapture === true && (
          <p className="text-caption text-text-disabled" role="status" data-activity-status>
            {activityStatus}
          </p>
        )}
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
    {section === 'settings-editing' && <EditingSection />}
    {section === 'settings-startup' && <StartupSection />}
    {section === 'settings-journal' && <JournalSection />}
    {section === 'settings-capture' && <CaptureSection />}
    {section === 'settings-intelligence' && <IntelligenceSection />}
    {section === 'settings-export' && <ExportSection />}
    {section === 'settings-transcriber' && (
      <div id="settings-transcriber">
        <SectionHead title="转写" />
        <TranscriberSection />
      </div>
    )}
    {section === 'settings-plugins' && (
      <div id="settings-plugins">
        <SectionHead title="插件" />
        <PluginsSection />
      </div>
    )}
  </div>
);

export default SettingsSurface;
