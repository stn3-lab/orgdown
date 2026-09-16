#!/usr/bin/env node
/**
 * Builds the local service into one file the shell can run (`ADR-0076`).
 *
 * The shell starts `apps/api`, which is TypeScript. In a checkout that is fine —
 * whoever runs `pnpm dev` has a Node that strips types — but a shipped
 * application cannot assume any Node at all, let alone a recent one, so the
 * service is bundled to plain JavaScript here and later run by the Node inside
 * Electron (`ELECTRON_RUN_AS_NODE`, see `src/app-paths.ts`).
 *
 * One file, because the alternative is shipping a `node_modules` tree beside
 * the app: the workspace packages the service imports are bundled in, and only
 * `node:` builtins are left external.
 */

import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where this package starts. */
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repository = path.resolve(packageRoot, '..', '..');
const outputDirectory = path.join(packageRoot, 'out', 'service');

mkdirSync(outputDirectory, { recursive: true });

const result = await build({
  entryPoints: [path.join(repository, 'apps', 'api', 'src', 'server.ts')],
  outfile: path.join(outputDirectory, 'server.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  /*
   * `node:` builtins are external by default on this platform, which is what we
   * want: they belong to the interpreter. Everything else — including the
   * workspace packages the service imports — is bundled in, because a shipped
   * application has no `node_modules` to resolve them from.
   */
  sourcemap: false,
  logLevel: 'warning',
});

if (result.errors.length > 0) {
  process.exit(1);
}

console.log(`Built the service: ${path.relative(packageRoot, path.join(outputDirectory, 'server.js'))}`);
