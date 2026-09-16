#!/usr/bin/env node
/**
 * Fails when the probes and the register that lists them disagree.
 *
 * `docs/guides/ui-probes.md` is where a reader finds out that a question about
 * the interface has already been measured, and how to measure it again. Its
 * table is a promise in both directions: every probe in `scripts/` is a row
 * somebody can run, and every row names a file that exists.
 *
 * That is the same shape as the register `ADR-0218` guards for the decisions —
 * and this corpus has grown past fifty, through a run of rounds where a probe
 * per promise became the habit. A probe nobody listed is a measurement nobody
 * will run again; a row whose file is gone sends the next person to an empty
 * command. Neither is visible while reading either file alone.
 *
 * `scripts/ui-probe.mjs` is not a probe: it is the runner every browser probe
 * goes through, and it is documented in the prose above the table.
 *
 * ```bash
 * node scripts/check-probes.mjs
 * ```
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const runner = 'ui-probe.mjs';
const register = join(repoRoot, 'docs/guides/ui-probes.md');

/** Every probe in the repository, in a stable order. */
const probes = readdirSync(join(repoRoot, 'scripts'))
  .filter((name) => name.endsWith('-probe.mjs') && name !== runner)
  .sort();

/** The rows of the register: the file each one names. */
const listed = new Set(
  [...readFileSync(register, 'utf8').matchAll(/^\|\s*`scripts\/([a-z0-9-]+-probe\.mjs)`/gmu)].map(
    (row) => row[1],
  ),
);

const problems = [];

for (const probe of probes) {
  if (!listed.has(probe)) {
    problems.push(`${probe} 没有进 docs/guides/ui-probes.md 的表格：没人会再跑它`);
  }
}
for (const row of listed) {
  if (!probes.includes(row)) {
    problems.push(`docs/guides/ui-probes.md 列了 ${row}，但 scripts/ 里没有这个文件`);
  }
}

if (problems.length > 0) {
  console.error('探针与清单对不上（`ADR-0235`）：');
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exitCode = 1;
} else {
  console.log(`${probes.length} 条探针：每一条都在清单里，清单里的每一条都有文件。`);
}
