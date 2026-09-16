/**
 * Where the shell's pieces are, in a checkout and in a shipped application
 * (`ADR-0076`).
 *
 * The shell used to compute these from `app.getAppPath()` and assume the result
 * was a checkout: `../../apps/web/dist` and `apps/api/src/server.ts`. That is
 * true for `pnpm dev` and false for everything the user would ever install, so
 * the two layouts are decided here, in one place, where a test can look at both.
 */

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The four things the shell needs a path to. */
export interface AppPaths {
  /** The built web app the service serves. */
  readonly webRoot: string;
  /**
   * The service's entry point.
   *
   * A **bundle**, not a TypeScript source: a shipped application cannot assume
   * a system Node that strips types, so the service is built into one `.js` file
   * and run by the Node inside Electron (`build-service.mjs`).
   */
  readonly serviceEntry: string;
  /** The preload script the windows are given. */
  readonly preload: string;
  /** Icons and other shell-owned files. */
  readonly assets: string;
}

/** What the shell knows about its own installation when it starts. */
export interface AppLayout {
  /** Absolute path of the application directory (`app.getAppPath()`). */
  readonly appPath: string;
  /** Where an installed application keeps extra files (`process.resourcesPath`). */
  readonly resourcesPath: string;
  /** Whether this is a packaged application rather than a checkout. */
  readonly isPackaged: boolean;
  /**
   * How the shell recognises the root of a checkout.
   *
   * Injected so the layout can be described in a test without building a tree,
   * and so the marker lives in one named place when a test wants to change it.
   */
  readonly isWorkspaceRoot?: (directory: string) => boolean;
}

/**
 * The marker of this repository.
 *
 * A checkout is the directory that **has** it, rather than "two levels above the
 * package": `app.getAppPath()` is not always the package directory. Starting the
 * shell as `electron out/main.js` — which is how a tool that launches Electron
 * with a script does it, and how `playwright._electron` does — reports `out/`,
 * and the old `../..` then resolved the web build to `apps/apps/web/dist`: the
 * application quit at startup saying it had not been built.
 */
const WORKSPACE_MARKER = 'pnpm-workspace.yaml';

/** How far up a checkout may be nested before this stops looking. */
const ROOT_SEARCH_LIMIT = 8;

/** Whether a directory is the root of this repository. */
const defaultIsWorkspaceRoot = (directory: string): boolean =>
  existsSync(join(directory, WORKSPACE_MARKER));

/**
 * Finds the checkout a directory belongs to.
 *
 * @param from - Directory to start at.
 * @param isRoot - How to recognise the root.
 * @returns The root's path, or `null` when there is none above `from`.
 */
const workspaceRootOf = (from: string, isRoot: (directory: string) => boolean): string | null => {
  let current = from;
  for (let step = 0; step < ROOT_SEARCH_LIMIT; step += 1) {
    if (isRoot(current)) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
  return null;
};

/**
 * Resolves the shell's own paths for the layout it is running in.
 *
 * Packaged: everything the shell runs ships beside it, under
 * `<resources>/app/` for the shell and `<resources>/{web,service}/` for the two
 * things it starts. From a checkout: the web app is the one Vite built, and the
 * service is the bundle this package's own build step wrote.
 *
 * @param layout - What Electron reports about the installation.
 * @returns The paths the shell runs from.
 */
export const resolveAppPaths = (layout: AppLayout): AppPaths => {
  if (layout.isPackaged) {
    return {
      webRoot: join(layout.resourcesPath, 'web'),
      serviceEntry: join(layout.resourcesPath, 'service', 'server.js'),
      preload: join(layout.appPath, 'preload.cjs'),
      assets: join(layout.appPath, 'assets'),
    };
  }

  const repository =
    workspaceRootOf(layout.appPath, layout.isWorkspaceRoot ?? defaultIsWorkspaceRoot) ??
    // No marker above it: a checkout-shaped layout beside the package, which is
    // what a repository without the marker would look like.
    join(layout.appPath, '..', '..');
  /*
   * Everything else hangs off the repository rather than off `appPath`, for the
   * same reason: `appPath` is `out/` when the shell is started with its script,
   * and `out/preload.cjs` is not a file.
   */
  const shell = join(repository, 'apps', 'desktop');
  return {
    webRoot: join(repository, 'apps', 'web', 'dist'),
    serviceEntry: join(shell, 'out', 'service', 'server.js'),
    preload: join(shell, 'preload.cjs'),
    assets: join(shell, 'assets'),
  };
};

/**
 * What starts the service, and how.
 *
 * In a checkout the default is the `node` on `PATH`. In a packaged application
 * there is no such assumption to make, so the **Electron binary runs itself** as
 * Node: `ELECTRON_RUN_AS_NODE=1` turns the executable into a plain Node process,
 * which is the only interpreter the application can be sure it ships. The
 * environment override still wins, because a developer packaging a build they
 * want to debug should be able to point it at something else.
 *
 * @param isPackaged - Whether this is a packaged application.
 * @param environment - The environment, for the override.
 * @returns The command and the extra environment it needs.
 */
export const serviceRuntime = (
  isPackaged: boolean,
  environment: Readonly<Record<string, string | undefined>>,
): { readonly command: string; readonly env: Readonly<Record<string, string>> } => {
  const override = environment.ORGDOWN_NODE;
  if (override !== undefined && override !== '') {
    return { command: override, env: {} };
  }
  return isPackaged
    ? { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }
    : { command: 'node', env: {} };
};
