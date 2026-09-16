/**
 * The Org files both shapes of OrgDown are measured against (`ADR-0031`).
 *
 * The application and the VS Code extension are two ways into the same
 * plain-text workspace, so they need the same material to be honest about: the
 * same awkward syntax to survive, and the same realistic workspace to open. Both
 * live here, in two layers, because they answer two different questions.
 *
 * | Layer | What it is | Who reads it |
 * | :--- | :--- | :--- |
 * | `corpus/` | **Inputs to parse.** One file per case: a fragment of Org written to pin down one piece of syntax, awkward cases included on purpose. Ported from the extension's fixtures by `scripts/port-fixtures.mjs`, which is the only thing that writes here. | the parser, highlighting and export tests of both projects |
 * | `workspaces/` | **A place to open.** A whole workspace — journal buckets, notes, settings — that an application can point itself at. | `pnpm dev:demo` in this application, and anyone who wants to look at the extension inside a real workspace |
 *
 * The split is not tidiness. A fragment is read by parsers, one call at a time,
 * and its value is that it is strange: its whole job is to be the case that
 * breaks something. A workspace is read by the product as a whole, and its value
 * is that it is consistent — the same file names, the same cross-references, a
 * timeline that reads like a week somebody actually had. One set doing both jobs
 * would be too tidy to catch anything and too strange to look like anything.
 *
 * `corpus/INDEX.md` records where the corpus came from and which cases are in
 * it, including why the GNU Org manual is not among them. This module reads from
 * disk, so it is for tests, scripts and the development server; the browser
 * bundle never imports it — the demo workspace is inlined by Vite's own
 * `import.meta.glob`.
 */

import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * The repository this package sits in.
 *
 * Found by walking up to the workspace file rather than from `import.meta.url`,
 * because half the callers run inside a browser-shaped test environment where
 * that URL is not a file URL and the corpus — which is only ever read from disk —
 * would be impossible to locate.
 *
 * @returns The repository root, or the working directory when it is not inside
 *   one (a test run from elsewhere resolves nothing and says so when it reads).
 */
const repositoryRoot = (): string => {
  let directory = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(directory, 'pnpm-workspace.yaml'))) {
      return directory;
    }
    const parent = dirname(directory);
    if (parent === directory) {
      break;
    }
    directory = parent;
  }
  return process.cwd();
};

/** Where the parseable corpus starts. */
export const corpusDirectory = join(repositoryRoot(), 'packages', 'orgdown-fixtures', 'corpus');

/** Where the whole-workspace fixtures start. */
export const workspacesDirectory = join(
  repositoryRoot(),
  'packages',
  'orgdown-fixtures',
  'workspaces',
);

/**
 * The directory of one workspace fixture.
 * @param name - Its directory name, e.g. `demo`.
 * @returns Its absolute path.
 */
export const workspacePath = (name: string): string => join(workspacesDirectory, name);

/** One case of the corpus. */
export interface CorpusCase {
  /** Suite and file, e.g. `F09-drawers/02-logbook-drawer.org`. */
  readonly path: string;
  /** Suite directory, e.g. `F09-drawers`. */
  readonly suite: string;
  /** The Org text to read. */
  readonly text: string;
}

/** Only the Org files are cases; `INDEX.md` is the directory's own note. */
const isCase = (name: string): boolean => name.endsWith('.org');

/**
 * Reads every case of the corpus.
 *
 * The order is by suite and then by file name, which is the order the port wrote
 * them in — so a failure names the same position every run, and a diff of
 * `INDEX.md` says what changed.
 *
 * @param directory - Where to read from; the shared corpus by default.
 * @returns The cases, in suite order.
 */
export const readCorpusCases = async (
  directory: string = corpusDirectory,
): Promise<readonly CorpusCase[]> => {
  const entries = await readdir(directory, { withFileTypes: true });
  const suites = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const cases: CorpusCase[] = [];
  for (const suite of suites) {
    const files = (await readdir(join(directory, suite))).filter(isCase).sort();
    for (const file of files) {
      cases.push({
        path: `${suite}/${file}`,
        suite,
        text: await readFile(join(directory, suite, file), 'utf8'),
      });
    }
  }

  return cases;
};

/**
 * The suite names in the corpus, for a caller that wants its shape without
 * reading every case.
 * @param directory - Where to read from; the shared corpus by default.
 * @returns The suite names, sorted.
 */
export const readCorpusSuites = async (
  directory: string = corpusDirectory,
): Promise<readonly string[]> => {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
};
