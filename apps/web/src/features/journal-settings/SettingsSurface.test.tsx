import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceProvider } from '@/app/providers/workspace-provider';
import { useWorkspace } from '@/app/providers/workspace-context';
import { SETTINGS_FILE } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import SettingsSurface from './SettingsSurface';

/** Holds the carrier the settings surface is writing to, so a test can read the file. */
const carrier: { storage: StoragePort | null } = { storage: null };

/** Reads the workspace's storage out of the provider the surface runs inside. */
const StorageProbe = () => {
  carrier.storage = useWorkspace().storage;
  return null;
};

/**
 * Answers the agent bridge's `/agents` request.
 * @param body - Catalogue the bridge should report.
 * @returns The fetch mock.
 */
const stubCatalogue = (body: unknown) => {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderSettings = (
  section: string,
  onExport: () => Promise<{ readonly files: number; readonly unreadable: readonly string[] }> =
    async () => ({ files: 0, unreadable: [] }),
) =>
  render(
    <WorkspaceProvider>
      <StorageProbe />
      <SettingsSurface section={section} onExport={onExport} />
    </WorkspaceProvider>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  carrier.storage = null;
});

describe('taking the workspace with you', () => {
  it('draws one section at a time, as rows on the page rather than nested cards', async () => {
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-appearance');

    // The margin chooses the section (`ADR-0279`); nothing else is drawn.
    await screen.findByRole('heading', { name: '外观' });
    const surfaces = [...document.querySelectorAll<HTMLElement>('[data-settings-surface]')];
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]).toHaveAttribute('data-settings-surface', 'appearance');
    for (const surface of surfaces) {
      expect(surface).not.toHaveClass('rounded-card');
      expect(surface).not.toHaveClass('bg-panel-surface');
      expect(surface).not.toHaveClass('shadow-card');
    }

    /*
     * A decision is a row: its name on the left, its control on the right, a
     * hairline under it. The full-width segmented bar that used to fill the page
     * is gone.
     */
    const appearance = screen.getByRole('group', { name: '明暗' });
    expect(appearance).not.toHaveClass('rounded-card', 'shadow-card');
    expect(appearance.closest('[class*="border-b"]')).not.toBeNull();
  });

  it('offers no journal direction, because the journal reads one way', async () => {
    /*
     * `ADR-0272`: the journal is a diary, and a diary is written forward. The
     * feed-shaped reading was a setting for a while; a setting that only one
     * kind of reader ever wants is a question the page should not ask.
     */
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-appearance');

    await screen.findByRole('group', { name: '明暗' });
    expect(screen.queryByRole('group', { name: '随记方向' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '最新在上' })).not.toBeInTheDocument();
  });

  it('can keep the fold gutter visible between caret moves', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const toggle = await screen.findByRole('switch', { name: '常驻显示折叠条' });
    expect(toggle).not.toBeChecked();

    await user.click(toggle);

    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly alwaysShowFoldGutter?: boolean;
      };
      expect(written.alwaysShowFoldGutter).toBe(true);
    });
  });

  it('previews and stores whether sections follow their heading level', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const choice = await screen.findByRole('group', { name: '标题与正文缩进' });
    const byLevel = within(choice).getByRole('button', { name: '按层级' });
    const flat = within(choice).getByRole('button', { name: '不缩进' });
    expect(byLevel).toHaveAttribute('aria-pressed', 'true');
    expect(byLevel).toHaveClass('border-border-default', 'bg-bg-nav-selected');
    expect(byLevel.querySelector('svg')).not.toBeNull();
    expect(flat).toHaveClass('hover:bg-bg-ui-hover');
    expect(flat.querySelector('svg')).toBeNull();
    expect(document.querySelectorAll('[data-heading-indent-preview]')).toHaveLength(2);

    await user.click(flat);

    await waitFor(() => expect(flat).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() =>
      expect(document.documentElement.dataset.headingIndent).toBe('flat'),
    );
    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly headingIndent?: string;
      };
      expect(written.headingIndent).toBe('flat');
    });
  });

  it('marks the selected frame style with more than the preview colour', async () => {
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const choice = await screen.findByRole('group', { name: '展开块边框' });
    const dashed = within(choice).getByRole('button', { name: '虚线' });
    const solid = within(choice).getByRole('button', { name: '实线' });

    expect(dashed).toHaveAttribute('aria-pressed', 'true');
    expect(dashed).toHaveClass('border-border-default', 'bg-bg-nav-selected');
    expect(dashed.querySelector('svg')).not.toBeNull();
    expect(solid).toHaveClass('hover:bg-bg-ui-hover');
    expect(solid.querySelector('svg')).toBeNull();
  });

  it('states what this workspace holds before asking how to change it', async () => {
    /*
     * The studied settings screens put three real usage numbers on the page.
     * This workspace is empty in the provider harness, so honest zeros are the
     * expected answer rather than a hidden or invented figure.
     */
    renderSettings('settings-workspace');

    const inventory = await screen.findByRole('group', { name: '工作区概况' });
    await waitFor(() => expect(within(inventory).getAllByText('0')).toHaveLength(3));
    expect(within(inventory).getByText('随记文件')).toBeInTheDocument();
    expect(within(inventory).getByText('文稿')).toBeInTheDocument();
    expect(within(inventory).getByText('附件')).toBeInTheDocument();
  });

  it('says how many files went into the archive', async () => {
    /*
     * The button promises "everything", so it says what everything was
     * (`ADR-0180`) — and it is the only export that is not a rendering.
     */
    const user = userEvent.setup();
    renderSettings('settings-workspace', async () => ({ files: 7, unreadable: [] }));

    await user.click(screen.getByRole('button', { name: '导出全部' }));

    // Scoped to this section: other sections report their own status too.
    const section = screen.getByRole('heading', { name: '工作区' }).closest('section');
    expect(await within(section as HTMLElement).findByRole('status')).toHaveTextContent(
      '已导出 7 个文件（一个压缩包：notes/ 与 journal/ 的原文件）。',
    );
  });

  it('names the files it could not read rather than dropping them quietly', async () => {
    const user = userEvent.setup();
    renderSettings('settings-workspace', async () => ({ files: 3, unreadable: ['notes/走后门.org'] }));

    await user.click(screen.getByRole('button', { name: '导出全部' }));

    const section = screen.getByRole('heading', { name: '工作区' }).closest('section');
    expect(await within(section as HTMLElement).findByRole('status')).toHaveTextContent(
      '有 1 个文件读不到，没有放进压缩包：notes/走后门.org。',
    );
  });
});

describe('where the window opens', () => {
  it('writes the startup choice into the workspace settings', async () => {
    /*
     * `ADR-0280`: the choice belongs to the workspace, so it is in the same
     * file the rest of the settings live in — and the start address reads it
     * on the next launch.
     */
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-startup');

    const group = await screen.findByRole('group', { name: '打开时' });
    await user.click(within(group).getByRole('button', { name: '进入随记' }));

    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly startup?: string;
      };
      expect(written.startup).toBe('journal');
    });
  });
});

describe('notifications', () => {
  it('offers no reminder controls while the notification system is off', async () => {
    stubCatalogue({ agents: [], defaultAgent: '' });
    const capture = renderSettings('settings-capture');

    await screen.findByRole('button', { name: '捕捉（空白）的快捷键：⌘⇧I' });
    expect(screen.queryByText('截止日提前提醒')).not.toBeInTheDocument();
    expect(screen.queryByText('到期时说一声')).not.toBeInTheDocument();

    capture.unmount();
    renderSettings('settings-appearance');

    await screen.findByRole('group', { name: '明暗' });
    expect(screen.queryByText('回顾提醒')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('回顾提醒的星期')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('回顾提醒的时间')).not.toBeInTheDocument();
  });
});

describe('journal time', () => {
  it('lets the reader choose how close records share one moment', async () => {
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-journal');

    const select = await screen.findByLabelText('合并相近记录');
    expect(select).toHaveValue('10');
    expect(within(select).getByRole('option', { name: '5 分钟' })).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: '30 分钟' })).toBeInTheDocument();
  });
});

describe('transcription', () => {
  it('names the program the workspace transcribes with, in the file the bridge reads', async () => {
    /*
     * `ADR-0164`: until now the program was named by an environment variable
     * read when the bridge started, which somebody using the packaged
     * application cannot set at all. Two fields here, saved when they are left —
     * and into **the file the bridge reads per request**, so choosing one takes
     * effect on the next recording with no restart.
     */
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-transcriber');

    const command = await screen.findByLabelText('转写程序');
    await user.type(command, 'whisper-cli');
    /*
     * `fireEvent.change` rather than `user.type`: typing goes through
     * `userEvent`'s key-name parser, where braces are syntax, and the user's
     * own text here is `-f {file} --output-txt`. What this test is about is
     * what the field holds and when it is saved, not how a keyboard produces
     * it.
     */
    fireEvent.change(screen.getByLabelText('转写参数'), {
      target: { value: '-f {file} --output-txt' },
    });
    // Leaving the field is what saves: every keystroke would otherwise be a
    // write to the workspace file, and a half-typed program is a program that
    // fails.
    await user.click(screen.getByRole('heading', { name: '转写' }));

    await waitFor(async () => {
      const text = await carrier.storage?.readText(SETTINGS_FILE);
      expect(text).toContain('"transcriber"');
    });
    const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
      readonly transcriber?: { readonly command?: string; readonly args?: string };
    };
    expect(written.transcriber).toEqual({
      command: 'whisper-cli',
      args: '-f {file} --output-txt',
    });
  });

  it('clears the choice when the program field is emptied', async () => {
    // Clearing is how a choice is unmade, and an empty string is not a program
    // name: the workspace goes back to saying nothing (`ADR-0012` §6).
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-transcriber');

    const command = await screen.findByLabelText('转写程序');
    await user.type(command, 'whisper-cli');
    await user.click(screen.getByRole('heading', { name: '转写' }));
    await waitFor(async () => {
      expect(await carrier.storage?.readText(SETTINGS_FILE)).toContain('whisper-cli');
    });

    await user.clear(command);
    await user.click(screen.getByRole('heading', { name: '转写' }));
    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly transcriber?: unknown;
      };
      expect(written.transcriber).toBeNull();
    });
  });
});

describe('agent settings', () => {
  it('lets the workspace choose an appearance, defaulting to dark', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-appearance');

    // Scoped to the row: the export section offers "深色" as well.
    const appearance = await screen.findByRole('group', { name: '明暗' });
    const dark = within(appearance).getByRole('button', { name: '深色' });
    expect(dark).toHaveAttribute('aria-pressed', 'true');

    const light = within(appearance).getByRole('button', { name: '浅色' });
    await user.click(light);

    // The choice is written to the workspace, so the pressed state follows it.
    await waitFor(() => expect(light).toHaveAttribute('aria-pressed', 'true'));
    expect(dark).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps the interface theme separate from light and dark', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-appearance');

    expect(document.documentElement.dataset.uiTheme).toBe('mist');
    /*
     * One language ships, so the row states it rather than offering a chooser
     * that has nothing to choose (`ADR-0266`).
     */
    expect(await screen.findByText('界面主题')).toBeInTheDocument();
    expect(screen.getByText('薄雾')).toBeInTheDocument();

    const appearance = screen.getByRole('group', { name: '明暗' });
    await user.click(within(appearance).getByRole('button', { name: '浅色' }));

    expect(document.documentElement.dataset.uiTheme).toBe('mist');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('lets the workspace choose how wide and how large a document is', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-appearance');

    /*
     * Two rows of the appearance section, and they are about the *document*
     * rather than the window: the note page and the timeline take their measure
     * and their text size from them (`ADR-0059`).
     */
    const width = await screen.findByRole('group', { name: '正文行宽' });
    expect(within(width).getByRole('button', { name: '默认' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(width).getByRole('button', { name: '宽' }));
    await waitFor(() =>
      expect(document.documentElement.dataset.readingWidth).toBe('wide'),
    );

    const size = await screen.findByRole('group', { name: '正文字号' });
    await user.click(within(size).getByRole('button', { name: '大' }));
    await waitFor(() => expect(document.documentElement.dataset.textSize).toBe('large'));
  });

  it('offers the Typora-style line preview beside element and source modes', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const mode = await screen.findByRole('group', { name: '编辑模式' });
    expect(within(mode).getByRole('button', { name: '实时预览' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(mode).getByRole('button', { name: '按行预览' }));

    await waitFor(() =>
      expect(within(mode).getByRole('button', { name: '按行预览' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly editorMode?: string;
      };
      expect(written.editorMode).toBe('line');
    });
  });

  it('previews and stores the expanded block frame treatment', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const frame = await screen.findByRole('group', { name: '展开块边框' });
    const dashed = within(frame).getByRole('button', { name: '虚线' });
    const solid = within(frame).getByRole('button', { name: '实线' });

    expect(dashed).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelectorAll('[data-source-frame-preview]')).toHaveLength(2);

    await user.click(solid);

    await waitFor(() => expect(solid).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() =>
      expect(document.documentElement.dataset.sourceFrameStyle).toBe('solid'),
    );
    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly sourceFrameStyle?: string;
      };
      expect(written.sourceFrameStyle).toBe('solid');
    });
  });

  it('turns the editor gutter on and off and stores the choice', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const gutter = await screen.findByRole('switch', {
      name: '显示折叠与拖拽边栏',
    });
    expect(gutter).toBeChecked();
    expect(
      screen.getByRole('switch', { name: '常驻显示折叠条' }),
    ).toBeInTheDocument();

    await user.click(gutter);

    await waitFor(() => expect(gutter).not.toBeChecked());
    expect(
      screen.queryByRole('switch', { name: '常驻显示折叠条' }),
    ).not.toBeInTheDocument();
    await waitFor(async () => {
      const written = JSON.parse((await carrier.storage?.readText(SETTINGS_FILE)) ?? '{}') as {
        readonly showEditorGutter?: boolean;
      };
      expect(written.showEditorGutter).toBe(false);
    });
  });

  it('keeps the fold-strip preference when the gutter is shown again', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const gutter = await screen.findByRole('switch', {
      name: '显示折叠与拖拽边栏',
    });
    const foldStrip = await screen.findByRole('switch', { name: '常驻显示折叠条' });
    await user.click(foldStrip);
    await waitFor(() => expect(foldStrip).toBeChecked());

    await user.click(gutter);
    await waitFor(() =>
      expect(
        screen.queryByRole('switch', { name: '常驻显示折叠条' }),
      ).not.toBeInTheDocument(),
    );
    await user.click(gutter);

    expect(
      await screen.findByRole('switch', { name: '常驻显示折叠条' }),
    ).toBeChecked();
  });

  it('hides the frame choice when source mode has no drawn frames', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-editing');

    const mode = await screen.findByRole('group', { name: '编辑模式' });
    expect(screen.getByRole('group', { name: '展开块边框' })).toBeInTheDocument();

    await user.click(within(mode).getByRole('button', { name: '源码' }));

    await waitFor(() =>
      expect(screen.queryByRole('group', { name: '展开块边框' })).not.toBeInTheDocument(),
    );
  });

  it('lets the workspace choose how an export looks and prints', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-export');

    /*
     * The layout is a workspace setting, like the appearance above it: it is
     * written through the same call, so the pressed state is the file's state.
     */
    const theme = await screen.findByRole('group', { name: '导出主题' });
    expect(within(theme).getByRole('button', { name: '跟随系统' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(theme).getByRole('button', { name: '书卷' }));

    await waitFor(() => {
      expect(within(theme).getByRole('button', { name: '书卷' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    // Changing the theme leaves the paper alone: each row is one decision.
    expect(
      within(screen.getByRole('group', { name: '纸张' })).getByRole('button', { name: 'A4' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('records a capture chord instead of asking for its spelling', async () => {
    /*
     * `F-CI-004`: the chords used to live in a JSON file, which is a settings
     * screen for a format rather than for a person. The user presses the keys;
     * what is stored is Electron's spelling, because the shell is what registers
     * it with the operating system.
     */
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-capture');

    const row = await screen.findByRole('button', { name: '捕捉（空白）的快捷键：⌘⇧I' });
    await user.click(row);
    // Recording: the label says what to do, and the keys are read from there.
    expect(screen.getByRole('button', { name: '捕捉（空白）的快捷键：⌘⇧I' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.keyboard('{Meta>}{Alt>}j{/Alt}{/Meta}');

    // The row shows the recorded chord, spelled the way a keyboard is read.
    expect(
      await screen.findByRole('button', { name: '捕捉（空白）的快捷键：⌘⌥J' }),
    ).toBeInTheDocument();
  });

  it('refuses a chord the other capture already uses', async () => {
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-capture');

    await user.click(await screen.findByRole('button', { name: '捕捉（空白）的快捷键：⌘⇧I' }));
    // ⌘⇧S is what "capture with context" is registered as.
    await user.keyboard('{Meta>}{Shift>}s{/Shift}{/Meta}');

    expect(await screen.findByText(/另一个捕捉用的是同一组键/)).toBeInTheDocument();
    // And nothing was written: the row still shows the chord it had.
    expect(
      screen.getByRole('button', { name: '捕捉（空白）的快捷键：⌘⇧I' }),
    ).toBeInTheDocument();
  });

  it('shows the page the export will be, and follows the choices', async () => {
    /*
     * US-OI-002.5: adjustable-but-invisible made these settings a guess. The
     * frame holds the export itself — the same renderer, the same layout — so it
     * cannot disagree with the file, and the paper rule is the file's own.
     */
    const user = userEvent.setup();
    stubCatalogue({ agents: [], defaultAgent: '' });
    renderSettings('settings-export');

    const preview = await screen.findByTitle('导出预览');
    expect(preview.getAttribute('srcdoc')).toContain('@page { size: A4');

    await user.click(within(screen.getByRole('group', { name: '纸张' })).getByRole('button', { name: 'Letter' }));

    await waitFor(() => {
      expect(preview.getAttribute('srcdoc')).toContain('@page { size: Letter');
    });
  });
  it('offers the agents this machine has, and marks the missing ones', async () => {
    stubCatalogue({
      agents: [
        { id: 'codex', label: 'Codex CLI', available: true },
        { id: 'claude', label: 'Claude Code', available: false },
      ],
      defaultAgent: 'codex',
    });
    renderSettings('settings-intelligence');

    expect(await screen.findByLabelText('使用的本地 agent')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Codex CLI' })).toBeEnabled();
    expect(screen.getByRole('option', { name: 'Claude Code（未安装）' })).toBeDisabled();
  });

  it('remembers the agent the user picks', async () => {
    const user = userEvent.setup();
    stubCatalogue({
      agents: [{ id: 'codex', label: 'Codex CLI', available: true }],
      defaultAgent: 'codex',
    });
    renderSettings('settings-intelligence');

    const select = await screen.findByLabelText('使用的本地 agent');
    // The bridge's default is a fallback, not a preference, so nothing is chosen yet.
    expect(select).toHaveValue('');

    await user.selectOptions(select, 'codex');

    await waitFor(() => expect(select).toHaveValue('codex'));
  });

  it('reports when this machine has no agent without a setup paragraph', async () => {
    stubCatalogue({
      agents: [{ id: 'codex', label: 'Codex CLI', available: false }],
      defaultAgent: 'codex',
    });
    renderSettings('settings-intelligence');

    expect(await screen.findByText(/未检测到可用的本地 agent/)).toBeInTheDocument();
    expect(screen.queryByLabelText('使用的本地 agent')).not.toBeInTheDocument();
    expect(screen.queryByText(/安装并登录/)).not.toBeInTheDocument();
  });

  it('reports a stopped bridge as an error rather than a tutorial', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    renderSettings('settings-intelligence');

    expect(await screen.findByText(/连接不上本地 agent 桥接/)).toBeInTheDocument();
    expect(screen.queryByText(/pnpm --filter @orgdown\/api dev/)).not.toBeInTheDocument();
  });
});

/*
 * A theme a plugin contributed (`F-DP-003` US5, `ADR-0160`): the first
 * declarative contribution — the manifest carries data and the application
 * renders it — and the export is where it shows.
 */
describe('an export theme a plugin contributed', () => {
  const theme = {
    id: 'sepia',
    name: '旧纸',
    colors: {
      background: '#f4ecd8',
      text: '#3b3226',
      accent: '#8b5e34',
      muted: '#6f6250',
      rule: '#ddd0b8',
      fill: '#ece2cc',
      code: '#ece2cc',
    },
  };

  /** Answers `/agents` and `/plugins` the way a running bridge would. */
  const stubBridgeWith = (plugins: readonly unknown[]) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/plugins')
          ? {
              ok: true,
              status: 200,
              text: async () => JSON.stringify({ plugins }),
            }
          : { ok: true, status: 200, text: async () => JSON.stringify({ agents: [], defaultAgent: '' }) },
      ),
    );
  };

  it('offers it in the theme row, with the plugin’s name on it', async () => {
    const user = userEvent.setup();
    stubBridgeWith([
      {
        id: 'sepia-plugin',
        name: '旧纸主题',
        version: '1.0.0',
        description: '',
        permissions: [],
        enabled: true,
        triggers: [],
        config: {},
        configFile: '.orgdown/plugins/sepia-plugin/config.json',
        schedule: null,
        themes: [theme],
      },
    ]);
    renderSettings('settings-export');

    const row = await screen.findByRole('group', { name: '导出主题' });
    const option = await within(row).findByRole('button', { name: '旧纸（旧纸主题）' });
    await user.click(option);

    // Choosing it is a workspace setting like any other; the row follows.
    await waitFor(() => expect(option).toHaveAttribute('aria-pressed', 'true'));
  });

  it('shows the sample in it, so the choice can be judged', async () => {
    stubBridgeWith([
      {
        id: 'sepia-plugin',
        name: '旧纸主题',
        version: '1.0.0',
        description: '',
        permissions: [],
        enabled: true,
        triggers: [],
        config: {},
        configFile: '.orgdown/plugins/sepia-plugin/config.json',
        schedule: null,
        themes: [theme],
      },
    ]);
    renderSettings('settings-export');

    const user = userEvent.setup();
    const row = await screen.findByRole('group', { name: '导出主题' });
    await user.click(await within(row).findByRole('button', { name: '旧纸（旧纸主题）' }));

    /*
     * The preview is the export (`ADR-0156`), so it has to draw a theme the
     * export can draw: the sample takes the plugin's own colours, and the
     * built-in theme that was there before is gone.
     */
    await waitFor(() => {
      const preview = screen.getByTitle('导出预览');
      expect(preview.getAttribute('srcDoc')).toContain('#f4ecd8');
      expect(preview.getAttribute('srcDoc')).not.toContain('#0f172a');
    });
  });
});
