#!/usr/bin/env node
/**
 * Fails when the active ADR register and its citations disagree.
 *
 * The working tree keeps only the decisions the current architecture rests on.
 * The rest of the historical register was consolidated and pruned, and that
 * changes what a citation means:
 *
 * * **an active record** must have a file in `docs/architecture/ADRs/`, a row in
 *   `ADRs/README.md`, and that row's link must name the file exactly;
 * * **a pruned record** may still be cited from prose, code comments and tests.
 *   Numbers `0002`–`0349` are preserved so a reader can find the original in git
 *   history, even though no file is in the working tree. `0001` is the one name
 *   that was never written, and the documents that explain its absence have to
 *   be able to say it;
 * * **a new record** starting at `0350` must exist, be listed, and be numbered
 *   without a gap. A citation to a new number before its file exists, or a
 *   number outside the historical range, is a citation to nothing and fails here.
 *
 * What it checks, then, is five facts and nothing else:
 *
 * 1. every active record file is a row in `ADRs/README.md`;
 * 2. every row points at the file it names, and no row names a missing record;
 * 3. every `ADR-NNNN` citation is either an active record, a pruned number in
 *    `0002`–`0349`, or the known-absent `0001`;
 * 4. new records from `0350` onward are contiguous;
 * 5. no file in the register uses a number outside the active or new range.
 *
 * It does **not** check that a citation is the *right* record (that is a
 * reader's judgement) or that a record's `Status` line is true (that is a
 * decision, and it is one of the things an ADR is for).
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

/** The first number a record may use after the consolidation. */
const NEW_RECORD_START = 350;

/** The pruned register's inclusive bounds. */
const HISTORICAL_FIRST = 2;
const HISTORICAL_LAST = 349;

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
 * The one number that may be cited without ever having had a file.
 *
 * `0001` was the first line of a "recommended records" list written before this
 * directory existed. No file was ever written for it, and the documents that
 * explain that — this check, the register, the overview and the backlog — have
 * to be able to name it.
 */
const KNOWN_ABSENT = '0001';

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
const listed = new Map();
for (const row of indexText.matchAll(/^\|\s*\[(\d{4})\]\(([^)]+)\)/gmu)) {
  if (listed.has(row[1])) {
    // A duplicate row is harmless only if both copies agree; keep the first and
    // let the file/link checks below speak if they do not.
    continue;
  }
  listed.set(row[1], row[2]);
}

const problems = [];

/** Whether a four-digit number is an allowed historical citation. */
const isHistorical = (number) =>
  number === KNOWN_ABSENT ||
  (Number(number) >= HISTORICAL_FIRST && Number(number) <= HISTORICAL_LAST);

/* 1. Every citation names an active record, a pruned one, or the known absent. */
for (const path of filesUnder(repoRoot)) {
  if (!CITING.test(path) || path === indexFile) {
    continue;
  }
  const text = readFileSync(path, 'utf8');
  for (const [line, content] of text.split('\n').entries()) {
    for (const mention of content.matchAll(/ADR-(\d{4})/gu)) {
      const number = mention[1];
      if (!records.has(number) && !isHistorical(number)) {
        problems.push(
          `${relative(repoRoot, path)}:${line + 1} 引用了 ADR-${number}，但没有这条记录`,
        );
      }
    }
  }
}

/* 2. Every active record is in the index, and every row points at its own file. */
for (const [number, name] of records) {
  const link = listed.get(number);
  if (link === undefined) {
    problems.push(`docs/architecture/ADRs/README.md 里没有列 ${name}`);
  } else if (link !== name) {
    problems.push(
      `docs/architecture/ADRs/README.md 的 ${number} 行指向 ${link}，实际文件是 ${name}`,
    );
  }
}

/* 3. The index has no row for a record that is not in the working tree. */
for (const [number, link] of listed) {
  if (!records.has(number)) {
    problems.push(
      `docs/architecture/ADRs/README.md 列了 ${number}（${link}），但工作树里没有这条记录`,
    );
  }
}

/* 4. New records are contiguous from 0350; the pruned range is not a gap. */
const newNumbers = [...records.keys()]
  .map(Number)
  .filter((number) => number >= NEW_RECORD_START)
  .sort((left, right) => left - right);
if (newNumbers.length > 0) {
  for (let number = NEW_RECORD_START; number <= newNumbers[newNumbers.length - 1]; number += 1) {
    if (!records.has(String(number).padStart(4, '0'))) {
      problems.push(
        `编号 ${String(number).padStart(4, '0')} 没有文件（0350 起的新记录要连续，空号是一个用过就丢的名字）`,
      );
    }
  }
}

/* 5. No record file may use the number that was never written. */
for (const [number, name] of records) {
  if (Number(number) < HISTORICAL_FIRST) {
    problems.push(`${name} 用了 ${KNOWN_ABSENT} 这个从未写过的编号`);
  }
}

if (problems.length > 0) {
  console.error('ADR 引用对不上：');
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exitCode = 1;
} else {
  const newCount = newNumbers.length;
  console.log(
    `${records.size} 条现行记录：每一条都在索引里，每个被引用的编号都有效。` +
      `历史范围 0002–0349 可引用；新记录从 0350 起连续（现有 ${newCount} 条）。`,
  );
}
