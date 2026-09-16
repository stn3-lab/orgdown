#!/usr/bin/env node
/**
 * Fails when a document has the same block of text twice in one line.
 *
 * The registers under `docs/` grow by appending, and twice in one session an
 * append left its paragraph in a row more than once: `module-map.md` had the
 * `ADR-0166` block five times over, and the `F-OE-006` row had `ADR-0168`'s. A
 * register that says yesterday's "still to do" five times is worse than no
 * register — it hides the current state behind its own history — and nothing in
 * the gate was looking for it.
 *
 * What it looks for is the shape that left those: a block of at least 120
 * characters immediately followed by an identical copy of itself, in one line.
 * Legitimate prose does not do that (a sentence repeated verbatim inside a table
 * cell is not writing, it is a copy), and the check is cheap because it searches
 * for a 120-character window rather than trying every length:
 *
 * ```bash
 * node scripts/check-duplicated-blocks.mjs
 * ```
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');

/** How long a repeated block has to be before it is a copy rather than a word. */
const MINIMUM = 120;

/** Directories that are not this repository's own writing. */
const SKIP = new Set(['node_modules', 'dist', 'dist-electron', 'out', '.git', 'coverage']);

/**
 * Every markdown file under a directory.
 *
 * @param directory - Where to start.
 * @returns Absolute paths, in a stable order.
 */
const markdownUnder = (directory) =>
  readdirSync(directory)
    .sort()
    .flatMap((name) => {
      if (SKIP.has(name)) {
        return [];
      }
      const path = join(directory, name);
      return statSync(path).isDirectory()
        ? markdownUnder(path)
        : name.endsWith('.md')
          ? [path]
          : [];
    });

/**
 * How many characters of a line repeat starting at `next` as at `at`.
 *
 * @param line - One line of a document.
 * @param at - Start of the first copy.
 * @param next - Start of the second.
 * @returns The length of the common prefix.
 */
const commonRun = (line, at, next) => {
  let length = 0;
  while (next + length < line.length && line[at + length] === line[next + length]) {
    length += 1;
  }
  return length;
};

/**
 * Finds the first copy of a block with itself right behind it.
 *
 * @param line - One line of a document.
 * @returns Where the copies are, or `null`.
 */
const duplicateIn = (line) => {
  for (let at = 0; at + 2 * MINIMUM <= line.length; at += 1) {
    const window = line.slice(at, at + MINIMUM);
    const next = line.indexOf(window, at + MINIMUM);
    if (next === -1) {
      continue;
    }
    /*
     * **Immediately** repeated: the second copy starts exactly where the first
     * ends. A long stretch that merely appears again later in the same line is
     * writing — two clauses of one list can share a prefix — and calling that a
     * duplicate would make this check fail on prose that is fine.
     */
    const run = commonRun(line, at, next);
    if (run >= MINIMUM && run === next - at) {
      return { at, next, length: run };
    }
  }
  return null;
};

const found = [];
for (const path of markdownUnder(repoRoot)) {
  for (const [index, line] of readFileSync(path, 'utf8').split('\n').entries()) {
    const duplicate = duplicateIn(line);
    if (duplicate !== null) {
      found.push(
        `${relative(repoRoot, path)}:${index + 1} — ${duplicate.length} characters repeated`,
      );
    }
  }
}

if (found.length > 0) {
  console.error('一份文档里有一段文字被贴了两遍（`docs/product/zh-cn/backlog.md` 的 §维护）：');
  for (const line of found) {
    console.error(`  ${line}`);
  }
  process.exitCode = 1;
} else {
  console.log('文档里没有相邻重复的段落');
}
