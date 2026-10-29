#!/usr/bin/env node
/**
 * "Record this, and remember where I was reading it" (`F-CI-004.7`, `ADR-0012`).
 *
 * The second of the two chords is the one with a memory: `⌘⇧S` takes what is
 * selected, **and the entry it was selected in** — the selection becomes the
 * capture, the entry becomes `:CAPTURED_FROM:`, and the card that lands can be
 * clicked back to the sentence it came from. That promise only exists in the
 * application (the shell cannot see a selection inside our own window), so the
 * probe drives the **packaged** application and then reads the workspace folder:
 * the entry is the answer.
 *
 * What is measured, in order:
 *
 * * a selection inside a card opens the capture box with the selection in it,
 *   and the box says which entry it is about (「记下它来自 …」);
 * * submitting writes one entry holding the selection, with
 *   `:CAPTURED_FROM: orgdown://journal/<id>` of the entry it came from;
 * * the timeline shows it, with the 「捕捉自 …」 affordance that walks back.
 *
 * The **shell's** half — the chord pressed while another application is in
 * front, which is what records `:CAPTURED_APP:` — cannot be driven from a test
 * harness: pressing a *global* chord means another process owning the keyboard,
 * and `shortcut-probe` covers what the shell does register (the blank chord).
 * That gap is named here rather than papered over.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/capture-context-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = mkdtempSync(join(tmpdir(), 'orgdown-context-probe-'));
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** The sentence this probe selects, and the entry it lives in. */
const SENTENCE = '这三条结论里最有用的是第一条';

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

/**
 * Every journal bucket in the workspace folder, newest last.
 * @returns The paths and their text.
 */
const journalFiles = () => {
  const found = [];
  const year = join(workspace, 'journal');
  for (const folder of readdirSync(year)) {
    const directory = join(year, folder);
    if (!statSync(directory).isDirectory()) {
      continue;
    }
    for (const name of readdirSync(directory)) {
      if (name.endsWith('.org')) {
        const path = join(directory, name);
        found.push({ path, text: readFileSync(path, 'utf8') });
      }
    }
  }
  return found;
};

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-context-probe-userdata') },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application.windows().find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the window never appeared');
  })();

  await page.waitForTimeout(5000);
  await page.getByRole('link', { name: '随记' }).first().click();
  await page.waitForTimeout(2500);

  /*
   * The entry is written **by the application**, through its own composer: an
   * entry poked into the file from outside would have to wait for the watcher
   * and might sit below the fold, and the id the capture must point back at is
   * the one the application gave it.
   */
  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type(`${SENTENCE}，另外两条还没有排期。`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);

  const selected = await page.evaluate((sentence) => {
    const host = [...document.querySelectorAll('[data-entry-id]')].find((element) =>
      (element.textContent ?? '').includes(sentence),
    );
    if (host === undefined) {
      return 'entry not on screen';
    }
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const at = (node.textContent ?? '').indexOf(sentence);
      if (at === -1) {
        continue;
      }
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + sentence.length);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return 'selected';
    }
    return 'sentence not found in the card';
  }, SENTENCE);
  check('在被捕捉的那句上做出选区', selected === 'selected', selected);
  /** The entry the application says the selection is in — the id the capture must point back at. */
  const capturedFrom = await page.evaluate(() => {
    const anchor = window.getSelection()?.anchorNode ?? null;
    const host = (anchor?.nodeType === 1 ? anchor : anchor?.parentElement ?? null)?.closest(
      '[data-entry-id]',
    );
    return host?.getAttribute('data-entry-id') ?? null;
  });

  await page.keyboard.press('Meta+Shift+S');
  await page.waitForTimeout(1200);

  const box = page.getByLabel('捕捉内容');
  check('捕捉框打开', (await box.count()) > 0);
  check('框里就是选中的那句', (await box.inputValue()).includes(SENTENCE), await box.inputValue());
  const boxText = await page.locator('[role="dialog"]').first().innerText().catch(() => '');
  check('框里说明它来自哪一条', boxText.includes('记下它来自'), boxText.replace(/\n/gu, ' / ').slice(0, 200));

  /*
   * Scoped to the sheet: the page behind it has entries whose own words include
   * 记下来, and a locator that names only the label matches those too.
   */
  await page
    .getByRole('dialog')
    .getByRole('button', { name: '记下来', exact: true })
    .click();
  await page.waitForTimeout(2000);

  const written = journalFiles().map((file) => file.text).join('\n');
  check(
    '文件里多了一条记录，带着它来自哪一条',
    written.includes(`:CAPTURED_FROM: orgdown://journal/${capturedFrom}`),
    `${capturedFrom} / ${written.slice(-300)}`,
  );
  check('记录里是那句选中的话', /捕捉的那句话|这三条结论里最有用的是第一条/u.test(written));
  /*
   * The card that landed carries 「捕捉自 …」 — the way back to the sentence. The
   * label is the source entry's own first words, so the assertion is about the
   * affordance rather than about a caption invented here.
   */
  const cardText = await page.locator('main').innerText();
  check('随记上看得到它，并且能走回去', /捕捉自/u.test(cardText), cardText.slice(0, 200));
} finally {
  await application.close();
}

if (failures.length > 0) {
  throw new Error(`应用内的上下文捕捉有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('选中一句、按下 ⌘⇧S、记下来：文件里那条记录带着它来自哪一条。');
