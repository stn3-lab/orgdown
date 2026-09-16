#!/usr/bin/env node
/**
 * The OrgDown command line (`F-CI-004.3`, `F-DP-007`).
 *
 * It exists for the same reason the bridge does: a thought arrives while the
 * user is in a terminal, a script or another editor, and asking them to open a
 * window first is asking them to lose it. It writes through the same core
 * functions as the interface, so what lands here is what lands there.
 */

import { writeFile } from 'node:fs/promises';
import { captureIntoWorkspace } from '../capture/journal-capture.ts';
import { exportWorkspace, searchWorkspace } from '../workspace/read-workspace.ts';
import { parseArgs, USAGE } from './args.ts';
import { EXIT_USAGE, runCapture } from './capture.ts';
import { runSearch } from './search.ts';
import { runExport } from './export.ts';

/** Reads everything standard input has. */
const readStdin = async (): Promise<string> => {
  let text = '';
  for await (const chunk of process.stdin) {
    text += typeof chunk === 'string' ? chunk : String(chunk);
  }
  return text;
};

const main = async (): Promise<number> => {
  const argv = process.argv.slice(2);
  const intent = parseArgs(argv);

  if (intent.kind === 'help') {
    process.stdout.write(USAGE);
    // Running the bare command is a question with no answer, so it reads the
    // usage text and says so through the exit code; `--help` was a request.
    return argv.length === 0 ? EXIT_USAGE : 0;
  }

  if (intent.kind === 'error') {
    process.stderr.write(`${intent.message}\n\n${USAGE}`);
    return EXIT_USAGE;
  }

  const stdout = (line: string): void => {
    process.stdout.write(`${line}\n`);
  };
  const stderr = (line: string): void => {
    process.stderr.write(`${line}\n`);
  };

  if (intent.kind === 'export') {
    return runExport({
      request: intent.request,
      env: process.env,
      collect: exportWorkspace,
      writeFile: async (path, text) => {
        await writeFile(path, text, 'utf8');
      },
      writeDocument: (text) => {
        process.stdout.write(text);
      },
      stdout,
      stderr,
    });
  }

  if (intent.kind === 'search') {
    return runSearch({
      request: intent.request,
      env: process.env,
      search: searchWorkspace,
      stdout,
      stderr,
    });
  }

  return runCapture({
    request: intent.request,
    env: process.env,
    stdinIsInteractive: process.stdin.isTTY === true,
    readStdin,
    write: captureIntoWorkspace,
    stdout,
    stderr,
  });
};

process.exitCode = await main();
