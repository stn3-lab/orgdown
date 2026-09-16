/**
 * The capture window, and the bridge the desktop shell injects (`F-CI-004`,
 * `ADR-0012` stage C2).
 *
 * A global shortcut cannot be seen by a page that does not have focus, so the
 * shell owns the OS-level chords and shows a small window that loads the same
 * application at `/?capture=blank` or `/?capture=context`. This module is the
 * vocabulary of that arrangement: how the request is recognised in the URL, and
 * how the page talks to the shell when one is there.
 *
 * Everything here is optional on purpose. Opened in a plain browser the same
 * URL shows the same box with no context attached, which is what makes the
 * surface testable and the shell unnecessary for development.
 */

import type { CaptureMode } from '@orgdown/orgdown-core';

/** Which of the two capture intentions the window was opened for. */
export type CaptureWindowMode = CaptureMode;

/**
 * What the shell learned about what was in front.
 *
 * Both fields are best effort (`ADR-0012` §5): the window title needs an
 * accessibility permission on macOS, the platform tools behind either may not
 * be installed, and a capture that waits for context would trade the thought
 * for a metadata field. Missing facts are omitted rather than guessed.
 */
export interface ShellCaptureContext {
  /** Stable identifier of the application in front, or `null`. */
  readonly app: string | null;
  /** Title of the window in front, or `null`. */
  readonly windowTitle: string | null;
}

/** A request to show the capture window, as the application reads it. */
export interface CaptureWindowRequest {
  readonly mode: CaptureWindowMode;
  /**
   * Context passed in the URL.
   *
   * Only the shell's development path uses this — the real shell answers over
   * the bridge after the box is on screen. It exists so a browser can exercise
   * the context surface without an Electron process.
   */
  readonly context: ShellCaptureContext;
  /**
   * Whether the shell refused to look (`ADR-0012` §5).
   *
   * A password manager or a private-browsing window in front is not "no context
   * available" — it is "this capture may not read anything", which includes the
   * clipboard. The flag exists so that decision is made by the layer that can
   * see the screen, and obeyed by the layer that can see the clipboard.
   */
  readonly withheld: boolean;
}

/**
 * The bridge the desktop shell exposes to the page.
 *
 * Deliberately small: four verbs about capturing and one subscription. Every
 * one of them has to work when the shell is absent, so nothing else may be
 * assumed to exist.
 */
export interface OrgDownShellBridge {
  /**
   * Asks the shell which capture this is, and what it can see.
   *
   * The mode comes back over the bridge rather than from the address because
   * the shell reuses one window for both chords: loading a page is fast, but
   * showing one that is already loaded is faster, and the difference is exactly
   * the difference between a keystroke and a wait (`ADR-0012` §4). In a browser
   * there is no bridge and the address is what says.
   */
  readCaptureRequest(): Promise<CaptureWindowRequest>;
  /** Says the capture was stored, so the shell can hide the window. */
  completeCapture(): void;
  /** Asks the shell to hide the window without storing anything. */
  dismissCapture(): void;
  /**
   * Asks the shell to show the capture window.
   *
   * The other direction of {@link onCaptureCommand}: a chord that arrived while
   * an OrgDown window had focus but no handler for it — the reader is on the
   * notes page, say — still has to end in a capture rather than in silence.
   *
   * @param mode - Which capture the chord meant.
   */
  requestCaptureWindow(mode: CaptureWindowMode): void;
  /**
   * Subscribes to a capture chord the shell received while a window had focus.
   * @param listener - Called with the mode the chord meant.
   */
  onCaptureCommand(listener: (mode: CaptureWindowMode) => void): void;
  /**
   * Subscribes to "this window is being opened for another capture".
   *
   * The shell reuses one window (`ADR-0012` §4), so the second capture of a
   * session arrives at a page that is already on screen: without this, the box
   * would still hold the previous thought and the previous context.
   *
   * @param listener - Called each time the window is shown.
   */
  onCaptureOpen(listener: () => void): void;
}

/** Narrows a platform title or identifier to one trimmed line, or `null`. */
const oneLine = (value: string | null): string | null => {
  const line = (value ?? '').replace(/\s+/g, ' ').trim();
  return line === '' ? null : line;
};

/**
 * Reads the capture request out of a URL's search string.
 *
 * `null` means "not a capture window", which is every normal visit to the
 * application. An unknown value is treated the same way: a typo in a URL should
 * open the application, not an empty box with no way out.
 *
 * @param search - Location search string, with or without the leading `?`.
 * @returns The request, or `null` when this is an ordinary page load.
 */
export const parseCaptureRequest = (search: string): CaptureWindowRequest | null => {
  const params = new URLSearchParams(search);
  const mode = params.get('capture');
  if (mode !== 'blank' && mode !== 'context') {
    return null;
  }

  /*
   * A blank capture infers nothing (`ADR-0012` §3): the two chords differ
   * exactly in whether the surroundings are recorded, so the surrounding facts
   * are dropped rather than carried along unused.
   */
  return mode === 'blank'
    ? { mode, context: { app: null, windowTitle: null }, withheld: false }
    : {
        mode,
        context: {
          app: oneLine(params.get('app')),
          windowTitle: oneLine(params.get('window')),
        },
        // A browser has nobody to ask about the surroundings, so nothing here
        // has been refused; the clipboard rule is the workspace setting.
        withheld: false,
      };
};

/**
 * Finds the shell's bridge, if this page was loaded by the shell.
 *
 * Validated field by field rather than trusted: a page can be given a global of
 * any shape by anything that manages to load in it, and calling a missing method
 * would turn a capture into a crash. An incomplete bridge is treated as no
 * bridge.
 *
 * @param scope - Object to look on; the global object by default.
 * @returns The bridge, or `null` when the application is not in the shell.
 */
export const readShellBridge = (
  scope: unknown = globalThis,
): OrgDownShellBridge | null => {
  const candidate = (scope as { readonly orgdownShell?: unknown }).orgdownShell;
  if (typeof candidate !== 'object' || candidate === null) {
    return null;
  }

  const record = candidate as Record<string, unknown>;
  const methods = [
    'readCaptureRequest',
    'completeCapture',
    'dismissCapture',
    'requestCaptureWindow',
    'onCaptureCommand',
    'onCaptureOpen',
  ] as const;

  return methods.every((name) => typeof record[name] === 'function')
    ? (candidate as OrgDownShellBridge)
    : null;
};

/*
 * Subscriptions are kept here rather than returned by the bridge.
 *
 * A function handed back across the shell's bridge is a promise about what the
 * other side does with a value, and the bridge's whole job is to be the one
 * place where "the shell said so" is true. So the page owns the listener list
 * and subscribes once: unsubscribing is a local operation, and the shell only
 * ever receives one callback per event.
 */

/** Pages listening for a chord the shell received. */
const commandListeners = new Set<(mode: CaptureWindowMode) => void>();
/** Pages listening for "this window is being opened again". */
const openListeners = new Set<() => void>();

/**
 * Subscribes to a capture chord the shell received.
 * @param listener - Called with the mode the chord meant.
 * @returns Unsubscribe function; a no-op outside the shell.
 */
export const onShellCaptureCommand = (
  listener: (mode: CaptureWindowMode) => void,
): (() => void) => {
  const bridge = readShellBridge();
  if (bridge === null) {
    return () => undefined;
  }

  if (commandListeners.size === 0) {
    bridge.onCaptureCommand((mode) => {
      for (const registered of [...commandListeners]) {
        registered(mode);
      }
    });
  }
  commandListeners.add(listener);
  return () => commandListeners.delete(listener);
};

/**
 * Subscribes to "the shell is opening this window for another capture".
 * @param listener - Called each time the window is shown.
 * @returns Unsubscribe function; a no-op outside the shell.
 */
export const onShellCaptureOpen = (listener: () => void): (() => void) => {
  const bridge = readShellBridge();
  if (bridge === null) {
    return () => undefined;
  }

  if (openListeners.size === 0) {
    bridge.onCaptureOpen(() => {
      for (const registered of [...openListeners]) {
        registered();
      }
    });
  }
  openListeners.add(listener);
  return () => openListeners.delete(listener);
};
