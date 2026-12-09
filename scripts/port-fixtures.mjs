/**
 * Ports the Org Mode corpus from the sibling `orgdown-vscode` repository into
 * the shared fixture package, where both shapes of OrgDown can read it.
 *
 * Why port rather than reinvent: that corpus is a curated set of real Org
 * constructs — headlines, lists, every kind of block, drawers, properties,
 * timestamps, links, inline markup, footnotes, macros, LaTeX, tables, comments,
 * includes, archive subtrees, malformed syntax, and multilingual text. OrgDown's
 * parser is simpler than theirs, but the *inputs* are what both projects need to
 * survive, and they are the author's own work.
 *
 * What is deliberately not ported: `0000-org-guide.org` and
 * `0001-org-manual.org`, which are Org Mode documentation under the GNU Free
 * Documentation License. This repository is MIT; third-party documentation does
 * not belong in it.
 *
 * The source convention: inside `#+BEGIN_FIXTURE` a line that would confuse
 * their fixture parser is escaped with a leading comma, and the parser strips
 * it. The corpus here is the *unescaped* text, because that is the text a user
 * would have in a file.
 *
 * Usage: node scripts/port-fixtures.mjs [path-to-orgdown-vscode-fixtures]
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

/** The repository a checkout came from, for the provenance note. */
const remoteOf = (directory) => {
  try {
    return execFileSync('git', ['-C', directory, 'remote', 'get-url', 'origin'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .trim()
      .replace(/^git@([^:]+):/, 'https://$1/')
      .replace(/\.git$/, '');
  } catch {
    return 'unknown';
  }
};

/** The commit a checkout is on, or `unknown` when it is not a repository. */
const commitOf = (directory) => {
  try {
    return execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
};

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = resolve(
  process.argv[2] ?? join(REPO_ROOT, '..', 'orgdown-vscode', 'test', 'fixtures'),
);
const TARGET = join(REPO_ROOT, 'apps', 'web', 'src', 'test-fixtures', 'corpus');

/** Files that are third-party documentation and must not be copied here. */
const THIRD_PARTY = /^(0000|0001)-/;

/**
 * Removes the fixture-file escape.
 * @param {string} line - One line as it appears inside a fixture block.
 * @returns The line as the user would have written it.
 */
const unescape = (line) => {
  const match = /^(\s*),(.*)$/.exec(line);
  return match === null ? line : `${match[1]}${match[2]}`;
};

/**
 * Turns a case name into a file name.
 * @param {string} name - Case name, or an empty string.
 * @param {number} index - Position within the source file.
 * @returns A sorted-friendly file name.
 */
const slug = (name, index) => {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const position = String(index).padStart(2, '0');
  return `${position}-${cleaned === '' ? 'case' : cleaned}.org`;
};

/**
 * Reads the cases out of one fixture file.
 *
 * A file with no cases (the malformed-syntax and multilingual fixtures) is one
 * input on its own.
 *
 * @param {string} text - Fixture file contents.
 * @returns Cases, each with a name and the unescaped input.
 */
const extractCases = (text) => {
  const lines = text.split('\n');
  /** @type {{ name: string, input: string }[]} */
  const cases = [];
  let index = 0;

  for (let cursor = 0; cursor < lines.length; cursor += 1) {
    const nameLine = /^\s*#\+name:\s*(.*)$/i.exec(lines[cursor]);
    const next = lines[cursor + 1] ?? '';
    if (nameLine === null || !/^\s*#\+begin_fixture/i.test(next)) {
      continue;
    }

    const body = [];
    for (let line = cursor + 2; line < lines.length; line += 1) {
      if (/^\s*#\+end_fixture/i.test(lines[line])) {
        cursor = line;
        break;
      }
      body.push(unescape(lines[line]));
    }

    index += 1;
    cases.push({ name: nameLine[1].trim(), input: body.join('\n') });
  }

  if (cases.length === 0) {
    return [{ name: 'whole file', input: lines.map(unescape).join('\n') }];
  }

  return cases;
};

const main = async () => {
  const entries = (await readdir(SOURCE)).filter(
    (name) => name.endsWith('.org') && !THIRD_PARTY.test(name),
  );

  await rm(TARGET, { recursive: true, force: true });
  await mkdir(TARGET, { recursive: true });

  const index = [
    '# Org corpus — provenance',
    '',
    'Ported from the sibling `orgdown-vscode` repository by',
    '`node scripts/port-fixtures.mjs`, which is the only thing that writes here.',
    'Re-run it when that corpus changes.',
    '',
    `* Source: ${remoteOf(SOURCE)}`,
    `* Commit: ${commitOf(SOURCE)}`,
    `* Ported: ${new Date().toISOString()}`,
    '',
    'The inputs are the unescaped fixture text: inside the source files a leading',
    'comma escapes a line that would confuse the fixture parser, and that comma is',
    'not part of the Org Mode text.',
    '',
    'Not ported: `0000-org-guide.org` and `0001-org-manual.org`, which are Org Mode',
    'documentation under the GNU Free Documentation License.',
    '',
    '| File | Case |',
    '| :--- | :--- |',
  ];

  let total = 0;
  for (const entry of entries.sort()) {
    const source = await readFile(join(SOURCE, entry), 'utf8');
    const directory = join(TARGET, basename(entry, '.org'));
    await mkdir(directory, { recursive: true });

    const cases = extractCases(source);
    for (const [position, testCase] of cases.entries()) {
      const file = slug(testCase.name, position + 1);
      await writeFile(join(directory, file), `${testCase.input}\n`, 'utf8');
      index.push(`| \`${basename(entry, '.org')}/${file}\` | ${testCase.name} |`);
      total += 1;
    }
  }

  index.push('', `Total: ${total} inputs from ${entries.length} files.`);
  await writeFile(join(TARGET, 'INDEX.md'), `${index.join('\n')}\n`, 'utf8');

  console.log(`Ported ${total} inputs from ${entries.length} files into ${TARGET}`);
};

await main();
