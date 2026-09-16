#!/usr/bin/env node
/**
 * Fails when a document calls something "still to do" that the ledger says is done.
 *
 * `docs/product/zh-cn/product-model.md` §6 stages the product, and a stage that
 * is not finished lists what is left by naming the ledger's ids — *「待做（登记在
 * `backlog.md`）：…（`B1`）、…（`B2`）」*. Two things can then go wrong, and both
 * were true when this check was written:
 *
 * * the list cites something the ledger has since marked ✅ — the stage table
 *   says a feature is missing that shipped several rounds ago, and a reader who
 *   skims it (which is what a stage table is for) plans around a hole that is
 *   not there. The `D` row named `B1`, `B2`, `B3` and `B4`, all four of which had
 *   landed;
 * * the list cites an id no heading carries — a citation to nothing, which is
 *   the same complaint `check-adr-references.mjs` makes about `ADR-0001`.
 *
 * What it checks is those two facts and nothing else: every id a stage table
 * names in a "still to do" list has a heading in the ledger, and that heading is
 * not marked ✅. Whether the *prose* of a row is true is a reader's judgement, and
 * the ledger itself is where each claim's evidence lives.
 *
 * ```bash
 * node scripts/check-pending-claims.mjs
 * ```
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const productModel = join(repoRoot, 'docs/product/zh-cn/product-model.md');
const backlog = join(repoRoot, 'docs/product/zh-cn/backlog.md');

/** The shape a stage row uses to hand work to the ledger. */
const PENDING_LIST = /待做\*\*（登记在 `backlog\.md`）[：:]([^|]*)/gu;

/** One id from the ledger, as the stage rows write it: `` `B2` ``. */
const ID = /`([A-G][0-9]+)`/gu;

const model = readFileSync(productModel, 'utf8');
const ledger = readFileSync(backlog, 'utf8');

/** Every heading in the ledger, by the id it starts with. */
const headings = new Map();
for (const line of ledger.split('\n')) {
  const heading = /^### ([A-G][0-9]+) (.+)$/u.exec(line);
  if (heading !== null) {
    headings.set(heading[1], heading[2]);
  }
}

const cited = [];
for (const list of model.matchAll(PENDING_LIST)) {
  for (const id of list[1].matchAll(ID)) {
    cited.push(id[1]);
  }
}

let failed = false;
for (const id of new Set(cited)) {
  const heading = headings.get(id);
  if (heading === undefined) {
    console.error(`阶段表说「${id}」还没做，而账本里没有这一条——引用了一个不存在的东西。`);
    failed = true;
    continue;
  }
  if (/—\s*(✅|⛔)/u.test(heading)) {
    console.error(
      `阶段表把「${id}」列在待做里，账本里的 ${id} 已经写着：${heading}\n` +
        '  要么阶段表过期了，要么账本把一条没做完的事记成做完了——两句话不能同时是真的。',
    );
    failed = true;
  }
}

if (failed) {
  process.exitCode = 1;
} else {
  console.log(
    `待做清单与账本一致：${new Set(cited).size} 个被点名的条目都在账本里，且没有被记成完成。`,
  );
}
