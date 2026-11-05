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
 *    for whoever reaches for it next. A token may legitimately exist only under
 *    a responsive variant (`sm:text-doc-title`), so the sample checks the base
 *    utility and its standard responsive variants before calling it absent.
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
const noteRoute = `/notes/${encodeURIComponent('技术调研')}`;
const ROUTES = [
  '/welcome',
  '/timeline',
  '/notes',
  noteRoute,
  `${noteRoute}?view=canvas`,
  '/tasks',
  '/insight',
  '/settings',
];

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

  /* 1. Every declared token is real: some class computes what the file says. */
  const effective = await page.evaluate((entries) => {
    const variants = ['', 'sm:', 'md:', 'lg:', 'xl:'];
    const rows = [];
    for (const [name, declaredPair] of entries) {
      const pairs = [];
      for (const variant of variants) {
        const sample = document.createElement('span');
        sample.className = `${variant}text-${name}`;
        sample.textContent = 'x';
        document.body.appendChild(sample);
        const style = getComputedStyle(sample);
        const line = style.lineHeight === 'normal' ? 0 : Number.parseFloat(style.lineHeight);
        pairs.push(`${Number.parseFloat(style.fontSize)}/${line}`);
        sample.remove();
      }
      rows.push({
        name,
        pair: pairs.includes(declaredPair) ? declaredPair : pairs[0],
      });
    }
    return rows;
  }, [...declaredScale.entries()]);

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
        // Display type is deliberately bounded by its composition, not the
        // interface scale; the welcome hero names that exception explicitly.
        if (element.closest('[data-display-type]') !== null) {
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

  /*
   * A working destination is named by the rail or compact bar, so its `h1`
   * remains in the accessibility tree but is not painted inside the paper
   * (`ADR-0316`). The open document is the exception: its identity is content
   * and keeps a bounded display size at every width.
   */
  await page.setViewportSize({ width: 390, height: 844 });
  const phonePageRoutes = ['/notes', '/tasks', '/insight', '/settings'];
  const phoneIdentities = [];
  for (const route of phonePageRoutes) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const identity = await page.evaluate(() => {
      const heading = document.querySelector('h1');
      if (heading === null) {
        return null;
      }
      const rect = heading.getBoundingClientRect();
      const style = getComputedStyle(heading);
      const line = style.lineHeight === 'normal' ? 0 : Number.parseFloat(style.lineHeight);
      return {
        hidden: heading.classList.contains('sr-only') || rect.width <= 1,
        text: (heading.textContent ?? '').trim(),
        pair: `${Number.parseFloat(style.fontSize)}/${line}`,
      };
    });
    if (identity === null) {
      throw new Error(`${route} 在 390px 下没有页面标题。`);
    }
    phoneIdentities.push({ route, ...identity });
  }

  const visibleTitles = phoneIdentities.filter((identity) => !identity.hidden);
  if (visibleTitles.length > 0) {
    for (const identity of visibleTitles) {
      console.log(`    ✗ ${identity.route} 把一级导航名重复画进正文「${identity.text}」`);
    }
    throw new Error('一级导航的标题应只供辅助技术读取。');
  }

  await page.goto(`${base}${noteRoute}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const documentTitle = await page.locator('[data-document-title] h1').evaluate((heading) => {
    const style = getComputedStyle(heading);
    return {
      fontSize: Number.parseFloat(style.fontSize),
      text: (heading.textContent ?? '').trim(),
    };
  });
  if (documentTitle.fontSize !== 28) {
    throw new Error(
      `手机上的文稿身份「${documentTitle.text}」是 ${String(documentTitle.fontSize)}px，应为 28px`,
    );
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`${base}${noteRoute}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const wideDocumentTitle = await page.locator('[data-document-title] h1').evaluate((heading) => {
    const style = getComputedStyle(heading);
    const line = style.lineHeight === 'normal' ? 0 : Number.parseFloat(style.lineHeight);
    return {
      pair: `${Number.parseFloat(style.fontSize)}/${line}`,
      text: (heading.textContent ?? '').trim(),
    };
  });
  if (wideDocumentTitle.pair !== '34/37') {
    throw new Error(
      `宽屏文稿身份「${wideDocumentTitle.text}」是 ${wideDocumentTitle.pair}，应为 text-doc-title 的 34/37`,
    );
  }
  console.log(
    `一级导航标题仅供辅助技术读取：${phoneIdentities
      .map((identity) => `${identity.route}「${identity.text}」`)
      .join(' · ')}；文稿标题 ${String(documentTitle.fontSize)}px → ${wideDocumentTitle.pair}`,
  );
} finally {
  await browser.close();
}
