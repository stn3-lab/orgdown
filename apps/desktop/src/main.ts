/**
 * The OrgDown desktop shell (ADR-0011).
 *
 * It is a shell, not a second application: the window loads the same web app
 * the browser loads, from a loopback origin served by the local service. That
 * is why there is no UI code in this package — a second rendering of an
 * interface is a second implementation, and they drift.
 *
 * What the shell owns is what a browser cannot:
 *
 * * starting the local service, which is also the app's origin;
 * * a real window, and the OS integration that goes with one;
 * * the global capture chords, the window they open, and the tray item that
 *   keeps both alive after the last window closes (`ADR-0012` §4 and §7).
 *
 * The workspace, the editing model and the agent bridge are unchanged. In
 * particular the renderer still reaches its files through the File System
 * Access API, so nothing in `apps/web` has to know this shell exists — and the
 * capture window writes through exactly the same path the main window does,
 * because it *is* the same application.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, watchFile, unwatchFile } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  DEFAULT_CAPTURE_SHORTCUTS,
  activityDayOf,
  readActivityCapture,
  readContextCapture,
  readCaptureShortcuts,
  SETTINGS_FILE,
  type CaptureMode,
} from '@orgdown/orgdown-core';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeTheme,
  powerMonitor,
  session,
  shell,
  Tray,
} from 'electron';
import { aboutPanelOptions } from './about.js';
import { applyNativeAppearance } from './appearance.js';
import { isPermissionGranted } from './permissions.js';
import { decideNavigation } from './navigation.js';
import { applicationMenuTemplate } from './menu.js';
import { readFrontmost } from './capture/frontmost.js';
import { recordActivity, sampleOf } from './activity/recorder.js';
import { resolveAppPaths, serviceRuntime } from './app-paths.js';
import { openedFolderOf } from './workspace/opened-folder.js';
import { windowPreferences } from './window-preferences.js';
import {
  describeWorkspace,
  rememberedWorkspaces,
  readShellConfig,
  writeShellConfig,
  type WorkspaceChoice,
} from './workspace/config.js';
import {
  listWorkspaceFiles,
  readWorkspaceBytes,
  readWorkspaceText,
  removeWorkspaceFile,
  workspaceFileMtime,
  workspaceFingerprintDigest,
  writeWorkspaceBytes,
  writeWorkspaceText,
} from './workspace/files.js';
import {
  captureChords,
  captureRoute,
  describeConflict,
  registerCaptureShortcuts,
} from './capture/shortcuts.js';

/**
 * Channels the preload speaks on.
 *
 * Spelled again in `preload.cjs`, which has to stay CommonJS and therefore
 * cannot import this module. The two lists are the whole contract between the
 * halves; changing one without the other is a capture that opens an empty box.
 */
const CHANNEL = {
  request: 'orgdown:capture-request',
  finished: 'orgdown:capture-finished',
  openWindow: 'orgdown:capture-window',
  command: 'orgdown:capture-command',
  open: 'orgdown:capture-open',
  workspaceRead: 'orgdown:workspace-read',
  workspaceChoose: 'orgdown:workspace-choose',
  workspaceRecent: 'orgdown:workspace-recent',
  workspaceSwitch: 'orgdown:workspace-switch',
  workspaceList: 'orgdown:workspace-list',
  workspaceReadText: 'orgdown:workspace-read-text',
  workspaceWriteText: 'orgdown:workspace-write-text',
  workspaceReadBytes: 'orgdown:workspace-read-bytes',
  workspaceWriteBytes: 'orgdown:workspace-write-bytes',
  workspaceRemove: 'orgdown:workspace-remove',
  workspaceModifiedAt: 'orgdown:workspace-modified-at',
  workspaceFingerprint: 'orgdown:workspace-fingerprint',
  appearance: 'orgdown:appearance',
} as const;

/**
 * Port the local service listens on inside the shell.
 *
 * Deliberately not the development default (3000): a developer may already be
 * running a bridge there, and two services fighting over a port is a confusing
 * way to learn that.
 */
const SERVICE_PORT = Number.parseInt(process.env.ORGDOWN_BRIDGE_PORT ?? '', 10) || 4317;

/**
 * Where the pieces live, in a checkout and in a packaged application
 * (`ADR-0076`).
 *
 * Read once, at startup: `app.getAppPath()` and `process.resourcesPath` do not
 * change while the process runs, and a window that resolved them per call would
 * be resolving them on a hot path for no reason.
 */
const PATHS = resolveAppPaths({
  appPath: app.getAppPath(),
  resourcesPath: process.resourcesPath,
  isPackaged: app.isPackaged,
});
const WEB_ROOT = PATHS.webRoot;
const PRELOAD = PATHS.preload;
const ASSETS = PATHS.assets;

/** How often the workspace configuration is re-read for chord changes. */
const CONFIG_POLL_MS = 2000;

/*
 * Where the shell keeps its *own* files — the remembered folder, the tray's
 * state, Chromium's caches. `ORGDOWN_WORKSPACE` can already point a checkout at
 * somebody else's notes; this is the same idea for the shell's memory, and it
 * exists because a probe (or a second checkout) must not write into the
 * configuration of the application a person actually uses (`ADR-0149` §4).
 */
const userDataOverride = process.env.ORGDOWN_USER_DATA?.trim() ?? '';
if (userDataOverride !== '') {
  app.setPath('userData', userDataOverride);
}

/** The service this shell started, so it can be stopped with the window. */
let service: ChildProcess | null = null;
let mainWindow: BrowserWindow | null = null;
let captureWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
/** Which capture the next request is for; set before the window is shown. */
let pendingCapture: CaptureMode = 'blank';
/** Whether the user asked to quit, rather than closing a window. */
let isQuitting = false;
/**
 * A folder an `open-file` event named before the application was ready
 * (`ADR-0149`).
 *
 * macOS delivers that event while the application is still starting — often
 * before `whenReady` — so the path is held here and adopted as soon as the
 * service can be handed it.
 */
let openedFolder: string | null = null;
/**
 * The folder this installation works in (`ADR-0039`).
 *
 * Read at startup from the shell's own configuration and handed to the service,
 * so the chords, the transcription, the published calendar and the window all
 * point at one folder. Null means the user has not chosen one yet.
 */
let workspace: WorkspaceChoice | null = null;

/**
 * The folders this installation has worked in, most recent first (`ADR-0252`).
 *
 * Kept here rather than read per request: the shell is the only writer of its
 * own configuration, and a switcher that read the file every time it opened
 * would be answering a question this process already knows.
 */
let remembered: readonly string[] = [];

/** The origin every window of this shell loads. */
const origin = (): string => `http://127.0.0.1:${SERVICE_PORT}`;

/**
 * Starts the local service.
 *
 * The entry point is a **bundle** of `apps/api` (`scripts/build-service.mjs`),
 * not its TypeScript source: a shipped application cannot assume a Node that
 * strips types, so the service is built into one file and run by the Node inside
 * Electron (`ADR-0076`).
 *
 * @returns The child process, or `null` when it could not be started.
 */
const startService = (): ChildProcess | null => {
  if (!existsSync(WEB_ROOT)) {
    console.error(
      `The web app has not been built yet.\nRun: pnpm --filter @orgdown/web build\nLooked in: ${WEB_ROOT}`,
    );
    return null;
  }
  if (!existsSync(PATHS.serviceEntry)) {
    console.error(
      `The service has not been built yet.\nRun: pnpm --filter @orgdown/desktop build\nLooked in: ${PATHS.serviceEntry}`,
    );
    return null;
  }

  const runtime = serviceRuntime(app.isPackaged, process.env);
  const child = spawn(runtime.command, [PATHS.serviceEntry], {
    env: {
      ...process.env,
      ...runtime.env,
      PORT: String(SERVICE_PORT),
      // The same origin, so the renderer's `/agents` calls never leave it.
      ORGDOWN_WEB_ROOT: WEB_ROOT,
      /*
       * The folder the user chose, so the service reads the same workspace the
       * window does (`ADR-0039`). Empty means "not chosen yet", which the
       * service already understands as "no workspace".
       */
      ORGDOWN_WORKSPACE: workspace?.path ?? '',
      /*
       * The version the user actually installed, so a plugin's `engines` is
       * judged against it rather than against a constant baked into the service
       * (`ADR-0143`). This is the only place that knows it: a shipped app's
       * version is its bundle's.
       */
      ORGDOWN_VERSION: app.getVersion(),
    },
    stdio: 'inherit',
  });

  child.on('error', (error) => {
    console.error('Could not start the OrgDown service.', error);
  });

  return child;
};

/**
 * Waits for the service to answer.
 *
 * Polling rather than a fixed delay: the first start reads the agent
 * definitions and the workspace, and guessing how long that takes is how a
 * window ends up showing a connection error that fixes itself a moment later.
 *
 * @param attempts - How many times to ask before giving up.
 * @returns `true` when the service answered.
 */
const waitForService = async (attempts = 50): Promise<boolean> => {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`${origin()}/health`);
      if (response.ok) {
        return true;
      }
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
};

/**
 * Grants what a feature uses, from a page of ours, and refuses the rest
 * (`ADR-0093`).
 *
 * The rule itself lives in `permissions.ts`, where it can be read and tested
 * without a window; this is only the wiring. Both handlers are set on purpose:
 * Electron documents that "most web APIs do a permission check and then make a
 * permission request if the check is denied", so a shell that answered only one
 * of the two would answer half the question — and the half it skipped is the one
 * that decides silently.
 */
const restrictPermissions = (): void => {
  session.defaultSession.setPermissionCheckHandler(
    (_contents, permission, requestingOrigin, details) =>
      isPermissionGranted({
        permission,
        requestingUrl: details.requestingUrl ?? requestingOrigin,
        origin: origin(),
        mediaType: details.mediaType,
      }),
  );

  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(
      isPermissionGranted({
        permission,
        requestingUrl: details.requestingUrl || contents.getURL(),
        origin: origin(),
        mediaTypes: 'mediaTypes' in details ? details.mediaTypes : undefined,
      }),
    );
  });
};

/**
 * Keeps a window on the application, and hands the web to the system
 * (`ADR-0240`).
 *
 * Electron's default for `target="_blank"` is a **new window of this
 * application** around somebody else's page — measured: clicking a link in a
 * note opened `https://example.com/` in a second OrgDown window, with no address
 * bar and no way to tell it apart from the app. A page must not be able to make a
 * window here, and the window a reader is in must not be navigated away from the
 * workspace: both are the same decision, taken by `decideNavigation`, which
 * allows this application's own pages and hands `http`/`https`/`mailto` to the
 * system.
 *
 * @param window - The window to guard.
 */
const guardNavigation = (window: BrowserWindow): void => {
  window.webContents.setWindowOpenHandler(({ url }) => {
    const decision = decideNavigation(url, origin());
    if (decision.action === 'external') {
      void shell.openExternal(decision.url);
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    const decision = decideNavigation(url, origin());
    if (decision.action === 'allow') {
      return;
    }
    event.preventDefault();
    if (decision.action === 'external') {
      void shell.openExternal(decision.url);
    }
  });
};

/**
 * Keeps macOS's native window buttons visible after history, focus and display
 * transitions.
 *
 * A transparent vibrant window can drop the buttons while the renderer remains
 * intact, especially after repeated browser-history traversals. Visibility is
 * therefore asserted at each lifecycle boundary rather than once at creation.
 *
 * @param window - The application window whose controls must stay visible.
 */
const keepMacWindowControlsVisible = (window: BrowserWindow): void => {
  if (process.platform !== 'darwin' || window.isDestroyed() || window.isFullScreen()) {
    return;
  }
  window.setWindowButtonVisibility(true);
};

/** Opens the application window, or brings the one that exists to the front. */
const openWindow = async (): Promise<void> => {
  if (mainWindow !== null && !mainWindow.isDestroyed()) {
    keepMacWindowControlsVisible(mainWindow);
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  const isMac = process.platform === 'darwin';
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    /*
     * The shell-boundary probe still needs a real renderer, but it must not
     * take the user's foreground. Keeping the window hidden lets Playwright
     * inspect and operate the same page without presenting a native window.
     */
    show: process.env.ORGDOWN_PROBE_HIDDEN !== '1',
    /*
     * The macOS window is the outer material. Native vibrancy supplies the
     * desktop light through the rail; the renderer paints the work-plane tint
     * and the paper above it. Other platforms keep their own opaque chrome.
     */
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset' as const,
          trafficLightPosition: { x: 18, y: 16 },
          vibrancy: 'under-window' as const,
          visualEffectState: 'active' as const,
          backgroundColor: '#00000000',
          transparent: true,
        }
      : {}),
    webPreferences: windowPreferences(PRELOAD),
  });

  if (isMac) {
    const keepControls = (): void => {
      keepMacWindowControlsVisible(window);
    };
    keepControls();
    window.on('focus', keepControls);
    /*
     * A transparent vibrant window can hide the native buttons when it loses
     * key-window status. Re-assert them on both the window and app event: the
     * latter also covers focus moving to another OrgDown window.
     */
    window.on('blur', keepControls);
    window.on('show', keepControls);
    window.on('restore', keepControls);
    window.on('ready-to-show', keepControls);
    window.webContents.on('did-finish-load', keepControls);
    window.webContents.on('did-navigate', keepControls);
    window.webContents.on('did-navigate-in-page', keepControls);
    window.on('leave-full-screen', keepControls);
    const keepOnBrowserBlur = (
      _event: Electron.Event,
      blurredWindow: BrowserWindow,
    ): void => {
      if (blurredWindow === window) {
        keepControls();
      }
    };
    app.on('browser-window-blur', keepOnBrowserBlur);
    window.once('closed', () => {
      app.off('browser-window-blur', keepOnBrowserBlur);
    });
  }

  mainWindow = window;
  guardNavigation(window);
  window.on('closed', () => {
    mainWindow = null;
  });
  await window.loadURL(`${origin()}/`);
};

/**
 * Creates the capture window, or returns the one already made.
 *
 * Built hidden at startup and reused, which is a requirement rather than an
 * optimisation: showing a loaded window takes milliseconds and loading one does
 * not, and a capture that takes a second is a capture the user will not make
 * (`ADR-0012` §4).
 *
 * @returns The capture window.
 */
const ensureCaptureWindow = (): BrowserWindow => {
  if (captureWindow !== null && !captureWindow.isDestroyed()) {
    return captureWindow;
  }

  const window = new BrowserWindow({
    width: 560,
    height: 360,
    show: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    // A capture box is not a task: it should not appear in the window list of
    // the desktop it is floating over.
    skipTaskbar: true,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const } : {}),
    webPreferences: windowPreferences(PRELOAD),
  });

  captureWindow = window;
  guardNavigation(window);
  window.on('closed', () => {
    captureWindow = null;
  });

  /*
   * Loaded once, with the mode the address can always be relied on to carry.
   * Which chord opened it arrives over the bridge for each capture, because a
   * second `loadURL` is the reload this window exists to avoid.
   */
  void window.loadURL(`${origin()}/?capture=blank`);
  return window;
};

/**
 * Shows the capture box for one of the two chords.
 * @param mode - Whether this capture records what is in front.
 */
const showCaptureWindow = (mode: CaptureMode): void => {
  pendingCapture = mode;
  const window = ensureCaptureWindow();
  window.show();
  window.focus();
  // Told after it is on screen: the box first, the surroundings second.
  window.webContents.send(CHANNEL.open);
};

/** Hides the capture window without destroying it, so the next one is instant. */
const hideCaptureWindow = (): void => {
  if (captureWindow !== null && !captureWindow.isDestroyed()) {
    captureWindow.hide();
  }
};

/** Which of our windows has focus, if any. */
const focusedWindowKind = (): 'main' | 'capture' | 'none' => {
  const focused = BrowserWindow.getFocusedWindow();
  if (focused === null) {
    return 'none';
  }
  if (captureWindow !== null && focused.id === captureWindow.id) {
    return 'capture';
  }
  return mainWindow !== null && focused.id === mainWindow.id ? 'main' : 'none';
};

/**
 * Handles a chord the operating system handed over.
 *
 * The route is decided by what has focus: only the application can see the
 * selection inside its own window, and a selection is what an origin is made of
 * (`ADR-0012` §7).
 *
 * @param mode - Which chord was pressed.
 */
const handleCaptureChord = (mode: CaptureMode): void => {
  const focused = focusedWindowKind();
  if (captureRoute(focused) === 'in-app' && mainWindow !== null) {
    mainWindow.webContents.send(CHANNEL.command, mode);
    return;
  }
  showCaptureWindow(mode);
};

/** Reads the workspace's capture configuration, or the defaults when it has none. */
const readWorkspaceCapture = async (): Promise<{
  readonly shortcuts: typeof DEFAULT_CAPTURE_SHORTCUTS;
  readonly includeContext: boolean;
  readonly recordActivity: boolean;
}> => {
  /*
   * The folder the shell knows about, and the environment as a fallback for a
   * developer running the shell against a checkout (`ADR-0039`).
   */
  const root = workspace?.path ?? process.env.ORGDOWN_WORKSPACE ?? '';
  if (root === '') {
    return { shortcuts: DEFAULT_CAPTURE_SHORTCUTS, includeContext: true, recordActivity: false };
  }

  const text = await readFile(join(root, SETTINGS_FILE), 'utf8').catch(() => null);
  return {
    shortcuts: readCaptureShortcuts(text),
    includeContext: readContextCapture(text),
    recordActivity: readActivityCapture(text),
  };
};

/**
 * Registers the chords, reporting any the system already owns.
 *
 * Re-run whenever the configuration changes, so a chord the user moved takes
 * effect without a restart, and the one they moved away from stops listening.
 */
/** What the tray says about the chords, before the recording marker is added. */
let captureStatus = 'OrgDown Legacy';

/** Whether the day is currently being recorded, for the tray's tooltip. */
let recordingActivity = false;

/** Writes the tray's tooltip from the two facts that decide it. */
const refreshTrayTooltip = (): void => {
  tray?.setToolTip(recordingActivity ? `${captureStatus} · 正在记录` : captureStatus);
};

const applyShortcuts = async (): Promise<void> => {
  const { shortcuts, includeContext } = await readWorkspaceCapture();
  /*
   * Turning context capture off releases the chord rather than ignoring it
   * (`ADR-0012` §7): after that there is no key that could record what the user
   * had in front, and the blank chord keeps working.
   */
  const chords = captureChords(shortcuts, { includeContext });
  const results = registerCaptureShortcuts(globalShortcut, chords, (mode) => {
    handleCaptureChord(mode);
  });

  const conflict = describeConflict(results);
  captureStatus =
    conflict === null
      ? `OrgDown Legacy · ${results.map((result) => result.accelerator).join(' / ')}`
      : `OrgDown Legacy · ${conflict}`;
  refreshTrayTooltip();

  if (conflict !== null) {
    // Reported rather than worked around: a shortcut that silently does nothing
    // is worse than one the user knows is taken.
    await dialog.showMessageBox({
      type: 'warning',
      message: conflict,
      detail: '可以在 .orgdown/config.json 的 captureShortcuts 里换一组按键。',
    });
  }
};

/**
 * How often the day is sampled while the shell is open.
 *
 * A minute is the resolution a person remembers their day in, and the writer
 * only appends when something changed or the heartbeat came due
 * (`shouldRecordSample`), so a minute of ticking is not a minute of lines.
 */
const ACTIVITY_TICK_MS = 60 * 1000;

/** The timer, when the workspace asked for recording. */
let activityTimer: ReturnType<typeof setInterval> | null = null;

/** Whether a tick is in flight, so a slow probe cannot pile ticks up. */
let activityBusy = false;

/** Which day's pruning has been done, so it happens once a day. */
let activityPrunedDay: string | null = null;

/** The workspace the record belongs to, or `''` when there is none yet. */
const activityRoot = (): string => workspace?.path ?? process.env.ORGDOWN_WORKSPACE ?? '';

/**
 * Takes one sample, and appends it when it says anything new.
 *
 * Everything a tick can fail at — a probe that finds nothing, a workspace that
 * went away, a disk that said no — is a line that was not written. None of them
 * may take the shell down: a record of a day is not worth losing the day for.
 */
const tickActivity = async (): Promise<void> => {
  if (activityBusy) {
    return;
  }
  const root = activityRoot();
  if (root === '') {
    return;
  }

  activityBusy = true;
  try {
    const now = new Date();
    const front = await readFrontmost();
    const sample = sampleOf({ now, idleSeconds: powerMonitor.getSystemIdleTime(), front });
    const day = activityDayOf(now);
    const prune = activityPrunedDay !== day;
    const outcome = await recordActivity(root, sample, { prune });
    if (prune) {
      activityPrunedDay = day;
    }
    if (outcome.pruned > 0) {
      console.log(`OrgDown: pruned ${outcome.pruned} activity day(s) past the window.`);
    }
  } catch (error) {
    console.warn('OrgDown: the activity record could not be written.', error);
  } finally {
    activityBusy = false;
  }
};

/**
 * Starts, stops or leaves the recorder alone, from the workspace's own setting.
 *
 * Off means nothing is sampled at all — not sampled and discarded, because the
 * only promise worth making about a feature like this is the one the user can
 * check by looking at `.orgdown/activity/` (`ADR-0152`). Turning it on takes
 * effect at once, so the answer to "is it recording?" is a file that is already
 * there rather than a minute of waiting.
 */
const applyActivityRecorder = async (): Promise<void> => {
  const { recordActivity: wanted } = await readWorkspaceCapture();
  recordingActivity = wanted;
  refreshTrayTooltip();

  if (wanted && activityTimer === null) {
    activityTimer = setInterval(() => void tickActivity(), ACTIVITY_TICK_MS);
    await tickActivity();
    return;
  }
  if (!wanted && activityTimer !== null) {
    clearInterval(activityTimer);
    activityTimer = null;
  }
};

/** Watches the workspace configuration so a changed chord or switch takes effect. */
const watchWorkspaceChords = (): void => {
  const root = workspace?.path ?? process.env.ORGDOWN_WORKSPACE ?? '';
  if (root === '') {
    return;
  }

  const file = join(root, SETTINGS_FILE);
  watchFile(file, { interval: CONFIG_POLL_MS }, () => {
    void applyShortcuts();
    void applyActivityRecorder();
  });
  app.on('before-quit', () => {
    unwatchFile(file);
    if (activityTimer !== null) {
      clearInterval(activityTimer);
      activityTimer = null;
    }
  });
};

/**
 * Puts the capture commands in the menu bar.
 *
 * It is also the reason the shell is still running: a global shortcut only
 * exists while a process listens, so the tray item is both the way to capture
 * and the way back to the window after the last one was closed.
 */
const installTray = (): void => {
  const icon = process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png';
  tray = new Tray(join(ASSETS, icon));
  tray.setToolTip('OrgDown Legacy');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '捕捉（空白）', click: () => showCaptureWindow('blank') },
      { label: '捕捉（带上正在用的应用）', click: () => showCaptureWindow('context') },
      { type: 'separator' },
      { label: '打开主窗口', click: () => void openWindow() },
      { label: '选择工作区…', click: () => void chooseWorkspace() },
      { type: 'separator' },
      {
        label: '退出 OrgDown',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]),
  );
};

/**
 * Asks the user for a folder, remembers it, and points everything at it.
 *
 * The one place the choice is made (`ADR-0039`). The path is remembered in the
 * shell's own configuration — it is the answer to "which workspace", so it
 * cannot live inside one — and then both halves follow it: the service is
 * restarted with the new `ORGDOWN_WORKSPACE`, and the windows reload so the
 * renderer opens the same folder through the file bridge instead of the one it
 * was showing.
 *
 * The service is restarted rather than told, because the workspace is what it
 * was started with: a service reading one folder while the window shows another
 * is exactly the confusion this menu item exists to remove.
 *
 * @returns The folder now in use, or `null` when the user cancelled.
 */
const chooseWorkspace = async (): Promise<WorkspaceChoice | null> => {
  const chosen = await dialog.showOpenDialog({
    title: '选择工作区文件夹',
    buttonLabel: '用这个文件夹',
    properties: ['openDirectory', 'createDirectory'],
  });
  const path = chosen.canceled ? undefined : chosen.filePaths[0];
  if (path === undefined) {
    return null;
  }

  return adoptWorkspace(describeWorkspace(path));
};

/**
 * Makes a folder the one this application works in, and remembers it.
 *
 * One body for every way a folder arrives — the tray's dialog, a folder the
 * application was opened with, a folder handed to a running instance
 * (`ADR-0149`) — because "which folder am I working in" has exactly one answer
 * and the paths that change it must not each decide what else to restart.
 *
 * @param choice - The folder, or `null` when there is nothing to adopt.
 * @returns The folder now in use, or `null`.
 */
const adoptWorkspace = async (choice: WorkspaceChoice | null): Promise<WorkspaceChoice | null> => {
  if (choice === null) {
    return null;
  }

  workspace = choice;
  remembered = rememberedWorkspaces(remembered, choice.path);
  await writeShellConfig(app.getPath('userData'), { workspace: choice.path, workspaces: remembered });
  await restartService();
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.reload();
  }
  await applyShortcuts();
  return choice;
};

/**
 * Stops the service and starts it again against the current workspace.
 */
const restartService = async (): Promise<void> => {
  service?.kill();
  service = null;
  service = startService();
  if (service === null || !(await waitForService())) {
    console.error('The OrgDown service did not come back after the workspace changed.');
  }
};

/** Wires the capture window's two questions and one notification. */
const installCaptureChannels = (): void => {
  /*
   * Answered after the box is on screen, and time-boxed inside `readFrontmost`:
   * if the frontmost application is not known quickly, the capture proceeds
   * without it (`ADR-0012` §4). A blank capture is never probed at all — the
   * two chords differ in exactly that (`ADR-0012` §3).
   */
  ipcMain.handle(CHANNEL.request, async () => {
    const mode = pendingCapture;
    if (mode === 'blank') {
      return { mode, context: { app: null, windowTitle: null }, withheld: false };
    }

    const facts = await readFrontmost();
    return {
      mode,
      context: { app: facts.facts.app, windowTitle: facts.facts.windowTitle },
      /*
       * Told, not inferred: "nothing was learned" and "the deny list stopped
       * this" are different answers, and the second one means the page may not
       * read anything either — including the clipboard (`ADR-0012` §5).
       */
      withheld: facts.withheld,
    };
  });

  ipcMain.on(CHANNEL.finished, (_event, stored: unknown) => {
    hideCaptureWindow();
    if (stored !== true) {
      console.warn('OrgDown: the capture was dismissed before it was stored.');
    }
  });

  ipcMain.on(CHANNEL.openWindow, (_event, mode: unknown) => {
    // Asked for by a page that received a chord it has no command for.
   showCaptureWindow(mode === 'context' ? 'context' : 'blank');
  });
};

/**
 * Answers the window's file questions (`ADR-0039`).
 *
 * The window asks; the shell does the work. That is the whole arrangement: the
 * page keeps its promise that workspace text is plain files the user owns, and
 * the shell keeps the path, which is the one thing the service also needs.
 *
 * Every handler refuses when there is no folder yet. The renderer only asks once
 * it has one, but a handler that guessed at a default would be a handler that
 * writes into somebody's home directory on a bad day.
 */
const installWorkspaceChannels = (): void => {
  /** The folder, or a refusal the caller can act on. */
  const root = (): string => {
    if (workspace === null) {
      throw new Error('No workspace folder has been chosen yet.');
    }
    return workspace.path;
  };

  ipcMain.handle(CHANNEL.workspaceRead, () => workspace);
  ipcMain.handle(CHANNEL.workspaceChoose, () => chooseWorkspace());
  /*
   * The folders a switcher may offer (`F-OE-005` US3, `ADR-0252`). Folders that
   * are not there any more are left out rather than listed as broken: a drive
   * that is unmounted today may be back tomorrow, so they stay in the file and
   * only this answer filters them.
   */
  ipcMain.handle(CHANNEL.workspaceRecent, () => ({
    current: workspace,
    folders: remembered
      .map((path) => describeWorkspace(path))
      .filter((choice): choice is WorkspaceChoice => choice !== null),
  }));
  ipcMain.handle(CHANNEL.workspaceSwitch, (_event, path: unknown) => {
    if (typeof path !== 'string') {
      return null;
    }
    return adoptWorkspace(describeWorkspace(path));
  });
  ipcMain.handle(CHANNEL.workspaceList, (_event, directory?: string) =>
    listWorkspaceFiles(root(), directory),
  );
  ipcMain.handle(CHANNEL.workspaceReadText, (_event, path: string) =>
    readWorkspaceText(root(), path),
  );
  ipcMain.handle(CHANNEL.workspaceWriteText, (_event, path: string, text: string) =>
    writeWorkspaceText(root(), path, text),
  );
  ipcMain.handle(CHANNEL.workspaceReadBytes, (_event, path: string) =>
    readWorkspaceBytes(root(), path),
  );
  ipcMain.handle(CHANNEL.workspaceWriteBytes, (_event, path: string, bytes: Uint8Array) =>
    writeWorkspaceBytes(root(), path, bytes),
  );
  ipcMain.handle(CHANNEL.workspaceRemove, (_event, path: string) =>
    removeWorkspaceFile(root(), path),
  );
  ipcMain.handle(CHANNEL.workspaceModifiedAt, (_event, path: string) =>
    workspaceFileMtime(root(), path),
  );
  ipcMain.handle(CHANNEL.workspaceFingerprint, () => workspaceFingerprintDigest(root()));
};

/**
 * Keeps AppKit in the same light or dark appearance as the renderer.
 *
 * The traffic lights are native controls, and macOS chooses their inactive
 * tint from the window's effective appearance. Without this handoff a dark
 * workspace on a light Mac gets light-mode controls that visually disappear
 * against the transparent window when focus leaves OrgDown.
 */
const installAppearanceChannel = (): void => {
  ipcMain.on(CHANNEL.appearance, (_event, preference: unknown) => {
    if (applyNativeAppearance(nativeTheme, preference)) {
      for (const window of BrowserWindow.getAllWindows()) {
        keepMacWindowControlsVisible(window);
      }
    }
  });
};

/*
 * A shipped application is **one** application (`ADR-0149`): opening a folder
 * while it already runs must move *that* window, not start a second copy — and a
 * second copy would fight the first for the service port, which is exactly what
 * used to happen. A checkout is allowed several instances, because developing
 * against one folder while another is open is the normal case.
 */
const isPrimaryInstance = !app.isPackaged || app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    // The second launch's own arguments: whatever folder it was opened with is
    // the folder the running window moves to.
    const folder = openedFolderOf({ argv, isPackaged: app.isPackaged });
    if (folder !== null) {
      void adoptWorkspace(describeWorkspace(folder));
    }
    void openWindow();
  });
}

/*
 * macOS's way of saying "opened with this": dragging a folder onto the icon,
 * "Open With", `open -a OrgDown ~/Notes`. It arrives before the application is
 * ready at launch time, and at any moment afterwards when something opens a
 * folder in an application that is already running.
 */
app.on('open-file', (event, path) => {
  event.preventDefault();
  const choice = describeWorkspace(path);
  if (choice === null) {
    return;
  }
  openedFolder = choice.path;
  // Before ready there is no service to hand it to, so startup picks it up.
  if (app.isReady() && service !== null) {
    void adoptWorkspace(choice).then(() => openWindow());
  }
});

app.whenReady().then(async () => {
  if (!isPrimaryInstance) {
    return;
  }
  /*
   * The name the menu bar shows (`ADR-0241`): `package.json` says
   * `@orgdown/desktop`, and until this line every item that named the
   * application named the package. Set before the menu is built, so the About,
   * Hide and Quit items name the product.
   */
  app.setName('OrgDown Legacy');
  /*
   * Both the menu (`ADR-0241`) and the About panel (`ADR-0242`) name the
   * product; the panel's text lives in `about.ts` so a test can read it.
   */
  app.setAboutPanelOptions(aboutPanelOptions(app.getName(), app.getVersion()));
  Menu.setApplicationMenu(Menu.buildFromTemplate(applicationMenuTemplate()));
  restrictPermissions();
  // Before the service starts: it is handed the path, not told about it later.
  {
    const rememberedConfig = await readShellConfig(app.getPath('userData'));
    remembered = rememberedConfig.workspaces;
    workspace = describeWorkspace(
      openedFolder ??
        openedFolderOf({ argv: process.argv, isPackaged: app.isPackaged }) ??
        rememberedConfig.workspace,
    );
  }
  if (workspace !== null) {
    // Opening a folder with the application is a choice like any other: the next
    // launch without one comes back to the same folder.
    remembered = rememberedWorkspaces(remembered, workspace.path);
    await writeShellConfig(app.getPath('userData'), {
      workspace: workspace.path,
      workspaces: remembered,
    });
  }
  service = startService();

  if (service === null || !(await waitForService())) {
    console.error('The OrgDown service did not answer; the window was not opened.');
    app.quit();
    return;
  }

  installCaptureChannels();
  installWorkspaceChannels();
  installAppearanceChannel();
  installTray();
  // Built before it is first needed, so the first capture is as fast as the rest.
  ensureCaptureWindow();
  await applyShortcuts();
  watchWorkspaceChords();
  await applyActivityRecorder();

  await openWindow();

  app.on('activate', () => {
    void openWindow();
  });
});

/*
 * A window is not the application here (ADR-0012 §7): the chords live only
 * while a process is listening, so closing the last window leaves the shell in
 * the menu bar rather than taking capture down with it. Quitting is the tray's
 * explicit action, or the platform's own.
 */
app.on('window-all-closed', () => {
  if (isQuitting) {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  // A chord that outlives the process would be a key that does nothing.
  globalShortcut.unregisterAll();
  service?.kill();
  service = null;
});
