/**
 * How the shell becomes an application (`ADR-0076`).
 *
 * What has to be inside the bundle, and why:
 *
 * * `out/` — the compiled shell **and** the bundled service
 *   (`scripts/build-service.mjs`). A shipped application cannot run TypeScript,
 *   so the service is a `.js` file by the time it lands here.
 * * `../web/dist` → `Resources/web` — the renderer, unchanged. The shell serves
 *   it from a loopback origin (`ADR-0011` §2), so it must be reachable as a
 *   directory rather than packaged inside the asar archive.
 * * `out/service` → `Resources/service` — the same file twice is not the point:
 *   keeping the service outside the archive is what lets the Electron binary
 *   run it as Node (`ELECTRON_RUN_AS_NODE`, `src/app-paths.ts`), which is the
 *   only interpreter the application can be sure it ships.
 *
 * `electronDist` points at the Electron the workspace already installed instead
 * of letting the packager fetch its own copy: the version is then the one
 * `pnpm dev` runs, and a machine that can start the shell can also package it.
 * Signing is deliberately off — a certificate is the maintainer's, not the
 * repository's (see `README.md`).
 */

const path = require('node:path');

const electronDist = path.join(path.dirname(require.resolve('electron')), 'dist');

module.exports = {
  appId: 'com.stn3.orgdown-legacy',
  productName: 'OrgDown Legacy',
  /*
   * The line `Info.plist` carries into the About panel and Finder's Get Info
   * (`ADR-0242`). It used to be the product's name, which said the name twice
   * and nothing else; the licence is the one `README.md` states, and the
   * copyright holder is deliberately left to `LICENSE`, where it is still a
   * placeholder.
   */
  copyright: '© OrgDown contributors · MIT',
  electronDist,
  directories: {
    output: 'dist',
    buildResources: 'assets',
  },
  files: ['out/**', 'preload.cjs', 'assets/**', 'package.json'],
  extraResources: [
    { from: 'out/service', to: 'service' },
    { from: '../web/dist', to: 'web' },
  ],
  mac: {
    category: 'public.app-category.productivity',
    /*
     * `dir` builds the application; `zip` is what can be handed to somebody.
     * A `dmg` is one word away and needs a window server — `hdiutil` hangs in a
     * session that has none, which is a build that looks broken rather than a
     * build that needs a desktop.
     */
    target: ['dir', 'zip'],
    icon: 'assets/icon.png',
    // No certificate here: an unsigned build runs on the machine that built it,
    // which is what a checkout can promise.
    identity: null,
  },
  win: {
    target: ['dir'],
    icon: 'assets/icon.png',
  },
  linux: {
    target: ['dir'],
    category: 'Office',
    icon: 'assets/icon.png',
  },
};
