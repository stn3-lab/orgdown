#!/usr/bin/env node
/**
 * Fails when a decision is cited but cannot be read, or exists but cannot be found.
 *
 * The register has grown past two hundred records by appending, and every one of
 * them is cited from prose, code comments, tests and the register itself. Three
 * things can go wrong with a citation, and all three are silent:
 *
 * * **a name that was never a record** — `ADR-0001` was the first entry of a
 *   "recommended records" list written before this directory existed, and three
 *   documents went on calling it a record ("are all accepted or superseded")
 *   although no file was ever written for it. A reader who follows the citation
 *   finds nothing, and the sentence around it cannot be checked;
 * * **a record nobody can find** — a decision that is not in `ADRs/README.md` is
 *   a decision nobody can look up, which is the whole reason the index exists;
 * * **a gap in the numbering** — a number that was used and then lost, which is
 *   exactly how the `ADR-0001` case started.
 *
 * What it checks, then, is four facts and nothing else:
 *
 * 1. every `ADR-NNNN` mentioned in a document, a source file or a test names a
 *    file in `docs/architecture/ADRs/`;
 * 2. every record file is a row in `ADRs/README.md`;
 * 3. every index row's link points at the file it names;
 * 4. the numbers run from `0002` with no gaps.
 *
 * It does **not** check that a citation is the *right* record (that is a reader's
 * judgement) or that a record's `Status` line is true (that is a decision, and it
 * is one of the things an ADR is for).
 *
 * ```bash
 * node scripts/check-adr-references.mjs
 * ```
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const recordsDirectory = join(repoRoot, 'docs/architecture/ADRs');
const indexFile = join(recordsDirectory, 'README.md');

/** Directories that are not this repository's own writing. */
const SKIP = new Set([
  'node_modules',
  'dist',
  'dist-electron',
  'out',
  '.git',
  'coverage',
  '.pnpm-store',
  'storybook-static',
]);

/** Extensions that cite a record: the registers, the code, and the checks. */
const CITING = /\.(md|ts|tsx|mjs)$/u;

/**
 * Numbers that may be cited without a record, each for a reason.
 *
 * `0001` is the one name that predates the register: it was the first line of a
 * "recommended records" list written before this directory existed, and no file
 * was ever written for it. The documents that *explain* that — this check, the
 * register's own note, the overview and the backlog entry — have to be able to
 * name it, and that is the only reason an absent number is allowed here at all.
 */
const KNOWN_ABSENT = new Set(['0001']);

/**
 * Every file under a directory, in a stable order.
 *
 * @param directory - Where to start.
 * @returns Absolute paths.
 */
const filesUnder = (directory) =>
  readdirSync(directory)
    .sort()
    .flatMap((name) => {
      if (SKIP.has(name)) {
        return [];
      }
      const path = join(directory, name);
      return statSync(path).isDirectory() ? filesUnder(path) : [path];
    });

/** The records that exist: number → file name. */
const records = new Map(
  readdirSync(recordsDirectory)
    .filter((name) => /^\d{4}-.+\.md$/u.test(name))
    .map((name) => [name.slice(0, 4), name]),
);

/** The rows of the index: number → the file its link names. */
const indexText = readFileSync(indexFile, 'utf8');
const listed = new Map(
  [...indexText.matchAll(/^\|\s*\[(\d{4})\]\(([^)]+)\)/gmu)].map((row) => [row[1], row[2]]),
);

const problems = [];

/* 1. Every citation names a record. */
for (const path of filesUnder(repoRoot)) {
  if (!CITING.test(path) || path === indexFile) {
    continue;
  }
  const text = readFileSync(path, 'utf8');
  for (const [line, content] of text.split('\n').entries()) {
    for (const mention of content.matchAll(/ADR-(\d{4})/gu)) {
      if (!records.has(mention[1]) && !KNOWN_ABSENT.has(mention[1])) {
        problems.push(
          `${relative(repoRoot, path)}:${line + 1} 引用了 ADR-${mention[1]}，但没有这条记录`,
        );
      }
    }
  }
}

/* 2 and 3. Every record is in the index, and every row points at its own file. */
for (const [number, name] of records) {
  const link = listed.get(number);
  if (link === undefined) {
    problems.push(`docs/architecture/ADRs/README.md 里没有列 ${name}`);
  } else if (link !== name) {
    problems.push(`docs/architecture/ADRs/README.md 的 ${number} 行指向 ${link}，实际文件是 ${name}`);
  }
}

/* 4. The numbers are contiguous from the first record they ever used. */
const numbers = [...records.keys()].map(Number).sort((left, right) => left - right);
for (let number = numbers[0]; number <= numbers[numbers.length - 1]; number += 1) {
  if (!records.has(String(number).padStart(4, '0'))) {
    problems.push(`编号 ${String(number).padStart(4, '0')} 没有文件（编号要连续，空号是一个用过就丢的名字）`);
  }
}

if (problems.length > 0) {
  console.error('ADR 引用对不上（`ADR-0218`）：');
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    `${records.size} 条记录：每个被引用的编号都有文件，每一条记录都在索引里，编号从 ${String(numbers[0]).padStart(4, '0')} 起连续。`,
  );
}
