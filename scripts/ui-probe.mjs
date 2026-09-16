#!/usr/bin/env node
/**
 * Runs a browser probe against the application, and puts everything back.
 *
 * Checking a screen means three things that each want a permission of their own
 * — start a server, open a browser, stop the server — and doing them as three
 * shell commands means three prompts for one result, every time. This does all
 * three in **one process**, so one approval covers a whole session of looking at
 * screens:
 *
 * ```bash
 * node scripts/ui-probe.mjs /tmp/probe.mjs --seed demo
 * ```
 *
 * The probe is an ordinary ES module that runs on import and prints what it
 * found; it reads `ORG_BASE` (set here) for the address to open. Its exit code
 * becomes this one's, so a probe that throws is a command that failed.
 *
 * Options:
 *
 * * `--seed <name>` — start the development server against a dataset
 *   (`VITE_WORKSPACE_SEED`), which is what screenshots of a realistic workspace
 *   need (`docs/guides/dev-datasets.md`);
 * * `--port <number>` — port to serve on; defaults to 4399;
 * * `--keep` — leave the server running and print its address, for a probe that
 *   needs to be driven by hand;
 * * `--attach <url>` — probe a server somebody else is already running (yours,
 *   from `pnpm dev`), and start nothing;
 * * `--timeout <ms>` — how long to wait for the server; defaults to 30 seconds.
 */

import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Where this repository starts. */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The application whose screens are being looked at. */
const appRoot = path.join(repoRoot, 'apps', 'web');

/**
 * The arguments that take a value, so the bare one can be told apart.
 *
 * Every option with a value belongs here: an option left out of this list is
 * parsed as a bare flag, and its value becomes a positional — which is how
 * `--attach <url>` used to start a *second* server on the default port instead
 * of attaching to the one the user already had running.
 */
const VALUED = ['--seed', '--port', '--timeout', '--attach'];

const { positionals, options } = process.argv.slice(2).reduce(
  (parsed, argument) => {
    if (VALUED.includes(argument)) {
      parsed.pending = argument;
      return parsed;
    }
    if (parsed.pending !== null) {
      parsed.options.set(parsed.pending, argument);
      parsed.pending = null;
      return parsed;
    }
    if (!argument.startsWith('--')) {
      parsed.positionals.push(argument);
    }
    return parsed;
  },
  { positionals: [], options: new Map(), pending: null },
);

/** Reads `--name value`, with a default. */
const option = (name, fallback) => options.get(name) ?? fallback;

const [probe] = positionals;
if (probe === undefined) {
  console.error('Usage: node scripts/ui-probe.mjs <probe.mjs> [--seed demo] [--port 4399]');
  process.exit(2);
}

const attach = option('--attach', '');
const port = Number(option('--port', '4399'));
const seed = option('--seed', '');
const keep = process.argv.includes('--keep');
const timeout = Number(option('--timeout', '30000'));
const base = attach === '' ? `http://127.0.0.1:${port}` : attach;

/*
 * Attaching starts nothing: the server is somebody else's, so there is nothing
 * to wait for and nothing to shut down afterwards.
 */
const server =
  attach === ''
    ? spawn(
        process.execPath,
        [
          path.join(appRoot, 'node_modules', 'vite', 'bin', 'vite.js'),
          '--port',
          String(port),
          '--strictPort',
          '--host',
          '127.0.0.1',
        ],
        {
          cwd: appRoot,
          env: seed === '' ? process.env : { ...process.env, VITE_WORKSPACE_SEED: seed },
          stdio: ['ignore', 'pipe', 'inherit'],
        },
      )
    : null;

let serverOutput = '';
server?.stdout.on('data', (chunk) => {
  serverOutput += String(chunk);
});

/** Waits until the server answers, or gives up. */
const waitForServer = async () => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (server !== null && server.exitCode !== null) {
      console.error(`The dev server exited with ${server.exitCode}.\n${serverOutput}`);
      process.exit(1);
    }
    try {
      const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        return;
      }
    } catch {
      // Not listening yet; the loop is the retry.
    }
    await delay(150);
  }
  console.error(`No server answered on ${base} within ${timeout}ms.\n${serverOutput}`);
  server?.kill('SIGTERM');
  process.exit(1);
};

/** Stops the server, and waits for it to actually go. */
const stopServer = async () => {
  if (server === null || server.exitCode !== null) {
    return;
  }
  server.kill('SIGTERM');
  const deadline = Date.now() + 5000;
  while (server.exitCode === null && Date.now() < deadline) {
    await delay(100);
  }
  if (server.exitCode === null) {
    server.kill('SIGKILL');
  }
};

process.on('SIGINT', () => {
  void stopServer().then(() => process.exit(130));
});
process.on('SIGTERM', () => {
  void stopServer().then(() => process.exit(143));
});

await waitForServer();

if (keep && attach === '') {
  console.log(`${base} (seeded with ${seed === '' ? 'your own workspace' : seed}) — Ctrl-C to stop`);
  // Stays alive until interrupted: the point of `--keep` is a server somebody
  // else drives.
  await new Promise(() => {});
}

// The probe reads this, so a probe is portable between this script and a server
// somebody already started by hand.
process.env.ORG_BASE = base;
try {
  await import(pathToFileURL(path.resolve(probe)).href);
} finally {
  await stopServer();
}

process.exit(0);
