#!/usr/bin/env node
/**
 * Someone who asked the system for less motion means it (`§7`, `ADR-0228`).
 *
 * The interaction table states two things about motion: it is *"Colour and
 * opacity only, under 300ms, and honour `prefers-reduced-motion`"*, and
 * *"Nothing moves on its own; every animation is the user's doing."* The second
 * is a claim about where motion comes from; the first is a claim a browser can
 * be asked about.
 *
 * `index.css` answers it with one rule — every transition and animation is set
 * to `0.01ms` when the system asks for less motion. Whether that rule still
 * reaches the elements that actually animate is a question about a media query,
 * so the probe opens the same screen twice:
 *
 * | Shape | A chip's `transition-duration` |
 * | :--- | :--- |
 * | system says nothing | the interface's own (tens of milliseconds) |
 * | system says *reduce* | `0.01ms` |
 *
 * The first half is the **control**: a stylesheet that simply stopped animating
 * would pass the reduced half and fail this one — and "nothing animates" is a
 * different product from "it animates unless you asked it not to".
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/reduced-motion-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/**
 * The transition and animation durations on a chip that changes colour on hover.
 *
 * A chip is the case the rule is about: `transition-colors` is how the interface
 * answers a pointer, and it is the animation a reader meets many times a minute.
 *
 * @param page - The page.
 * @returns Seconds, as the computed style reports them.
 */
const chipDurations = async (page) => {
  const chip = page.locator('button[aria-pressed]').first();
  await chip.waitFor({ timeout: 30_000 });
  return chip.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      transition: style.transitionDuration,
      animation: style.animationDuration,
      askedFor: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  });
};

/** Reads a computed duration like `0.15s` or `0.01ms` as milliseconds. */
const inMilliseconds = (value) => {
  const [first = '0'] = value.split(',');
  const trimmed = first.trim();
  return trimmed.endsWith('ms') ? Number.parseFloat(trimmed) : Number.parseFloat(trimmed) * 1000;
};

/* 1. A reader who asked for nothing: the interface animates. */
{
  const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const durations = await chipDurations(page);
    if (durations.askedFor) {
      throw new Error('这一半本来要量"系统没提要求"，但浏览器说它在减少动效。');
    }
    if (inMilliseconds(durations.transition) <= 1) {
      throw new Error(`还没人要求减少动效，标签的颜色就已经是瞬间变的（${durations.transition}）：这一半就不成立了。`);
    }
    if (inMilliseconds(durations.transition) > 300) {
      throw new Error(`标签的颜色过渡是 ${durations.transition}，超过了 §7 写的 300ms。`);
    }
    console.log(`未要求减少动效：过渡 ${durations.transition}，动画 ${durations.animation}（≤300ms）`);
  } finally {
    await browser.close();
  }
}

/* 2. A reader who asked: it does not. */
{
  const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const durations = await chipDurations(page);
    if (!durations.askedFor) {
      throw new Error('这一半要量"系统要求减少动效"，但浏览器没有报告这件事：量不到东西。');
    }
    const transition = inMilliseconds(durations.transition);
    const animation = inMilliseconds(durations.animation);
    if (transition > 1 || animation > 1) {
      throw new Error(`要求减少动效之后，标签还在动：过渡 ${durations.transition}，动画 ${durations.animation}。`);
    }
    console.log(`要求减少动效：过渡 ${durations.transition}，动画 ${durations.animation}（都被压到 0.01ms）`);
  } finally {
    await browser.close();
  }
}
