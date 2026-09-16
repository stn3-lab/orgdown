#!/usr/bin/env node
/**
 * Builds the shell into one file Electron can run (`ADR-0076`).
 *
 * The shell imports the workspace's source-only packages (`@orgdown/orgdown-core`
 * for the capture chords and the settings file). TypeScript's `outDir` keeps
 * those as bare imports, which resolves at runtime to `.ts` files — fine for a
 * Node that strips types and not fine for a shipped application. Bundling
 * removes the question: the only thing left external is `electron` itself, which
 * is the one import that must be the host's.
 */

import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where this package starts. */
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(packageRoot, 'out');

mkdirSync(outputDirectory, { recursive: true });

const result = await build({
  entryPoints: [path.join(packageRoot, 'src', 'main.ts')],
  outfile: path.join(outputDirectory, 'main.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // The host, not a library: Electron's own modules are the running application.
  external: ['electron'],
  sourcemap: false,
  logLevel: 'warning',
});

if (result.errors.length > 0) {
  process.exit(1);
}

console.log(`Built the shell: ${path.relative(packageRoot, path.join(outputDirectory, 'main.js'))}`);
