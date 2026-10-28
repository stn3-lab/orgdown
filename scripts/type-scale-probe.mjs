#!/usr/bin/env node
/**
 * The type scale, from the file that declares it to the pixels that show it
 * (`§4`, `ADR-0233`).
 *
 * §4 states the scale as a table — `text-h1-d` 34/41, `text-body` 17/26, and so
 * on — and the values live in `packages/design-tokens/src/tokens.css`. Two things
 * can go wrong between the table and the screen, and both are silent:
 *
 * 1. **a declared token that reaches nothing.** Tailwind v4 emits a utility (and
 *    the variable behind it) only when the class is **used in the source**, so a
 *    token nobody uses generates no CSS at all — and `className="text-h2-m"`
 *    then computes to the inherited body size. That was measured: the sample
 *    element for `text-h2-m` came back `16/24`, the browser's default, while the
 *    file said `20/25`. Two tokens were in that state (`--text-h2-m`,
 *    `--text-h3-m`) and are now gone: a value that no build contains is a trap
 *    for whoever reaches for it next.
 * 2. **a size that is not in the scale.** `text-[16px]` or a Tailwind default
 *    (`text-sm` is 14/20) renders text at a pair the design system never named,
 *    and it looks fine.
 *
 * So the probe reads the **declared** names out of the tokens file, asks the page
 * what each one computes to (a sample element per token), requires the two to
 * agree, and then walks the six screens requiring every **leaf** text element to
 * render at one of the effective pairs. The effective pairs come from the page,
 * not the file, so a workspace that scales its reading text (`text-content`,
 * `ADR-0059`) keeps working.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/type-scale-probe.mjs --seed demo
 * ```
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const ROUTES = ['/timeline', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

/** The scale as the tokens file declares it: name → `size/line-height`. */
const declaredScale = (() => {
  const css = readFileSync(join(repo, 'packages/design-tokens/src/tokens.css'), 'utf8');
  const sizes = new Map();
  const lines = new Map();
  for (const [, name, value] of css.matchAll(/--text-([a-z0-9-]+):\s*([^;]+);/gu)) {
    if (name.endsWith('--line-height')) {
      lines.set(name.slice(0, -'--line-height'.length), value.trim());
    } else {
      sizes.set(name, value.trim());
    }
  }
  /*
   * A size may be an alias — `--text-content: var(--text-body)` — so a
   * reference is followed once before the value is read. (An alias is also why
   * this probe compares against the page: the file's table is the *declaration*,
   * and what the browser computes is the answer.)
   */
  const resolve = (value) => {
    const reference = /var\(--text-([a-z0-9-]+)\)/u.exec(value)?.[1];
    return reference === undefined ? value : (sizes.get(reference) ?? value);
  };
  const resolveLine = (value) => {
    const reference = /var\(--text-([a-z0-9-]+)--line-height\)/u.exec(value)?.[1];
    return reference === undefined ? value : (lines.get(reference) ?? value);
  };

  const scale = new Map();
  for (const [name, size] of sizes) {
    const line = lines.get(name);
    const resolvedSize = Number.parseFloat(resolve(size));
    const resolvedLine = line === undefined ? Number.NaN : Number.parseFloat(resolveLine(line));
    if (!Number.isNaN(resolvedSize) && Number.isNaN(resolvedLine)) {
      // A token with no line height is a size the page reports as `normal`;
      // nothing in this file is one, and saying so is better than guessing.
      continue;
    }
    scale.set(name, `${resolvedSize}/${resolvedLine}`);
  }
  return scale;
})();

if (declaredScale.size === 0) {
  throw new Error('没有从 tokens.css 里读到字号声明——探针读错了文件。');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /* 1. Every declared token is real: the class computes what the file says. */
  const effective = await page.evaluate((names) => {
    const rows = [];
    for (const name of names) {
      const sample = document.createElement('span');
      sample.className = `text-${name}`;
      sample.textContent = 'x';
      document.body.appendChild(sample);
      const style = getComputedStyle(sample);
      const line = style.lineHeight === 'normal' ? 0 : Number.parseFloat(style.lineHeight);
      rows.push({ name, pair: `${Number.parseFloat(style.fontSize)}/${line}` });
      sample.remove();
    }
    return rows;
  }, [...declaredScale.keys()]);

  const broken = effective.filter((row) => row.pair !== declaredScale.get(row.name));
  if (broken.length > 0) {
    for (const row of broken) {
      const declared = declaredScale.get(row.name);
      const why =
        row.pair === '16/24'
          ? '（16/24 是浏览器默认：这个 token 没有被任何地方用到，Tailwind 因此根本没生成它）'
          : '';
      console.log(`    ✗ text-${row.name} 声明 ${declared}，实际 ${row.pair} ${why}`);
    }
    throw new Error(`有 ${broken.length} 个声明的字号在页面上不成立。`);
  }
  console.log(
    `声明的 ${effective.length} 个字号都成立：${effective.map((row) => `text-${row.name} ${row.pair}`).join(' · ')}`,
  );

  /* 2. Everything drawn is in the scale. */
  const pairs = new Set(effective.map((row) => row.pair));
  const distribution = new Map();
  const strays = [];

  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const leaves = await page.evaluate(() => {
      const rows = [];
      for (const element of document.querySelectorAll('p, span, div, h1, h2, h3, button, a, li, dd, dt, label, code, pre')) {
        // A leaf: the element's own text, not the text of its children (a
        // container inherits the body size while its children carry the tokens).
        if (element.children.length > 0) {
          continue;
        }
        // Assistive-only text is read, never drawn, so it is not typography.
        if (element.classList.contains('sr-only')) {
          continue;
        }
        const text = (element.textContent ?? '').trim();
        if (text === '') {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        const style = getComputedStyle(element);
        const line = style.lineHeight === 'normal' ? 0 : Number.parseFloat(style.lineHeight);
        rows.push({
          pair: `${Number.parseFloat(style.fontSize)}/${line}`,
          text: text.slice(0, 24),
          className: (element.className ?? '').toString().slice(0, 44),
        });
      }
      return rows;
    });

    for (const leaf of leaves) {
      distribution.set(leaf.pair, (distribution.get(leaf.pair) ?? 0) + 1);
      if (!pairs.has(leaf.pair)) {
        strays.push(`${route} ${leaf.pair} 「${leaf.text}」 ${leaf.className}`);
      }
    }
  }

  if (strays.length > 0) {
    for (const row of strays.slice(0, 8)) {
      console.log(`    ✗ ${row}`);
    }
    throw new Error(`有 ${strays.length} 处文字不在字号表里。`);
  }
  console.log(
    `每个路由的文字都在表里：${[...distribution.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([pair, count]) => `${pair}×${count}`)
      .join(' · ')}`,
  );
} finally {
  await browser.close();
}
