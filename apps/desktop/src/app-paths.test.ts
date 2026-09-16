import { describe, expect, it } from 'vitest';
import { resolveAppPaths, serviceRuntime } from './app-paths.js';

describe('where the shell runs from', () => {
  it('reads a checkout for what it is', () => {
    const paths = resolveAppPaths({
      appPath: '/repo/apps/desktop',
      resourcesPath: '/unused',
      isPackaged: false,
      // No marker above the fake path: the layout falls back to "two levels up
      // from the package", which is what a repository without one looks like.
      isWorkspaceRoot: () => false,
    });

    expect(paths.webRoot).toBe('/repo/apps/web/dist');
    // A bundle, not `apps/api/src/server.ts`: a shipped application cannot
    // assume a system Node that strips types.
    expect(paths.serviceEntry).toBe('/repo/apps/desktop/out/service/server.js');
    expect(paths.preload).toBe('/repo/apps/desktop/preload.cjs');
    expect(paths.assets).toBe('/repo/apps/desktop/assets');
  });

  it('finds the checkout even when the shell was started with its script', () => {
    /*
     * `app.getAppPath()` is `out/` when Electron is handed a script rather than a
     * directory — which is how tooling launches it, and how `playwright._electron`
     * does. The old `../..` then pointed the web build at `apps/apps/web/dist`,
     * and the application quit at startup saying it had not been built.
     */
    const paths = resolveAppPaths({
      appPath: '/repo/apps/desktop/out',
      resourcesPath: '/unused',
      isPackaged: false,
      isWorkspaceRoot: (directory) => directory === '/repo',
    });

    expect(paths.webRoot).toBe('/repo/apps/web/dist');
    expect(paths.serviceEntry).toBe('/repo/apps/desktop/out/service/server.js');
    expect(paths.preload).toBe('/repo/apps/desktop/preload.cjs');
    expect(paths.assets).toBe('/repo/apps/desktop/assets');
  });

  it('reads a packaged application from its own resources', () => {
    const paths = resolveAppPaths({
      appPath: '/Applications/OrgDown.app/Contents/Resources/app',
      resourcesPath: '/Applications/OrgDown.app/Contents/Resources',
      isPackaged: true,
    });

    expect(paths.webRoot).toBe('/Applications/OrgDown.app/Contents/Resources/web');
    expect(paths.serviceEntry).toBe(
      '/Applications/OrgDown.app/Contents/Resources/service/server.js',
    );
    expect(paths.assets).toBe('/Applications/OrgDown.app/Contents/Resources/app/assets');
  });
});

describe('what runs the service', () => {
  it('uses the Node on the path from a checkout', () => {
    expect(serviceRuntime(false, {})).toEqual({ command: 'node', env: {} });
  });

  it('runs the Electron binary as Node in a packaged application', () => {
    // The one interpreter the application can be sure it ships.
    const runtime = serviceRuntime(true, {});

    expect(runtime.command).toBe(process.execPath);
    expect(runtime.env.ELECTRON_RUN_AS_NODE).toBe('1');
  });

  it('lets the environment say otherwise, in both layouts', () => {
    // A developer debugging a packaged build has to be able to point it at a
    // different interpreter.
    expect(serviceRuntime(true, { ORGDOWN_NODE: '/opt/node' })).toEqual({
      command: '/opt/node',
      env: {},
    });
    expect(serviceRuntime(false, { ORGDOWN_NODE: '' })).toEqual({ command: 'node', env: {} });
  });
});
