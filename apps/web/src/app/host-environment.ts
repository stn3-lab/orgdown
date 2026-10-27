/**
 * The host facts the renderer can know before React paints.
 *
 * A host owns the window. The application only owns the surface inside it, so
 * these attributes decide whether native window chrome has to be given room;
 * they never authorize the page to draw its own title bar.
 */
export interface HostSignal {
  readonly kind?: unknown;
  readonly platform?: unknown;
}

/**
 * Applies the host identity to the document element.
 *
 * The browser is the default. Electron has to identify itself through the
 * preload bridge, and a platform is recorded only when that bridge supplies a
 * real string. Keeping this pure makes the boundary testable without booting
 * the application.
 *
 * @param root - The document element that carries host-scoped CSS.
 * @param host - The preload's host facts, when a preload exists.
 */
export const applyHostEnvironment = (root: HTMLElement, host?: HostSignal): void => {
  const isElectron = host?.kind === 'electron';
  root.dataset.host = isElectron ? 'electron' : 'web';

  if (isElectron && typeof host?.platform === 'string' && host.platform !== '') {
    root.dataset.platform = host.platform;
    return;
  }

  delete root.dataset.platform;
};
