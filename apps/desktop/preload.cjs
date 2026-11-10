/*
 * The bridge the capture window uses to reach the shell (`ADR-0012` §4).
 *
 * CommonJS on purpose. This package is ESM, but Electron loads a preload script
 * into a sandboxed renderer as CommonJS, and the sandbox is worth more here than
 * the module syntax: the capture window is the one window that writes into the
 * user's workspace, and it has no need for Node beyond this file.
 *
 * The contract is `OrgDownShellBridge` in
 * `apps/web/src/features/quick-capture/model/capture-window.ts`. The renderer
 * validates every method before trusting it, so a bridge missing one degrades to
 * "no shell" instead of to a crash — which is why the subscriptions return
 * nothing and the page keeps its own listener list.
 */

const { contextBridge, ipcRenderer } = require('electron');

/** Channels, in one place so main and preload cannot drift. */
const CHANNEL = {
  request: 'orgdown:capture-request',
  finished: 'orgdown:capture-finished',
  openWindow: 'orgdown:capture-window',
  command: 'orgdown:capture-command',
  open: 'orgdown:capture-open',
  /* The folder this installation works in (`ADR-0039`). */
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
};

/*
 * Facts about the host, not capabilities of it. The web app uses these to
 * reserve space for native window chrome; it must not draw a second title bar.
 */
contextBridge.exposeInMainWorld('orgdownHost', {
  kind: 'electron',
  platform: process.platform,
});

contextBridge.exposeInMainWorld('orgdownShell', {
  /** Which capture this is, and what the shell could see. */
  readCaptureRequest: () => ipcRenderer.invoke(CHANNEL.request),
  /** The capture was stored: the shell may hide the window. */
  completeCapture: () => ipcRenderer.send(CHANNEL.finished, true),
  /** The user walked away: hide the window, store nothing. */
  dismissCapture: () => ipcRenderer.send(CHANNEL.finished, false),
  /** The page cannot handle this chord; ask for the window instead. */
  requestCaptureWindow: (mode) => ipcRenderer.send(CHANNEL.openWindow, mode),
  /** A chord arrived while one of our windows had focus. */
  onCaptureCommand: (listener) => {
    ipcRenderer.on(CHANNEL.command, (_event, mode) => listener(mode));
  },
  /** This window is being shown for another capture. */
  onCaptureOpen: (listener) => {
    ipcRenderer.on(CHANNEL.open, () => listener());
  },
  /** Keeps native chrome, including macOS traffic lights, in the workspace theme. */
  setAppearance: (preference) => ipcRenderer.send(CHANNEL.appearance, preference),

  /*
   * The folder this installation works in (`ADR-0039`).
   *
   * The window asks the shell for it instead of picking one itself: the shell is
   * the half that can hand the same path to the local service, so the page and
   * the service read one folder rather than two.
   */
  workspace: {
    read: () => ipcRenderer.invoke(CHANNEL.workspaceRead),
    choose: () => ipcRenderer.invoke(CHANNEL.workspaceChoose),
    recent: () => ipcRenderer.invoke(CHANNEL.workspaceRecent),
    switchTo: (path) => ipcRenderer.invoke(CHANNEL.workspaceSwitch, path),
    list: (directory) => ipcRenderer.invoke(CHANNEL.workspaceList, directory),
    readText: (path) => ipcRenderer.invoke(CHANNEL.workspaceReadText, path),
    writeText: (path, text) => ipcRenderer.invoke(CHANNEL.workspaceWriteText, path, text),
    readBytes: (path) => ipcRenderer.invoke(CHANNEL.workspaceReadBytes, path),
    writeBytes: (path, bytes) => ipcRenderer.invoke(CHANNEL.workspaceWriteBytes, path, bytes),
    remove: (path) => ipcRenderer.invoke(CHANNEL.workspaceRemove, path),
    modifiedAt: (path) => ipcRenderer.invoke(CHANNEL.workspaceModifiedAt, path),
    fingerprint: () => ipcRenderer.invoke(CHANNEL.workspaceFingerprint),
  },
});
