#!/usr/bin/env node
/**
 * The Enter an input method commits with is not the box's Enter (`ADR-0287`).
 *
 * Writing Chinese means pressing Enter to commit the candidate window. The
 * browser hands that press to the field as an ordinary `Enter`, so a composer
 * that sends on Enter used to send **twice**: the pinyin still being composed,
 * and then the sentence — and in the journal the pinyin became the heading of
 * a record nobody writes down.
 *
 * The probe types pinyin, dispatches the two shapes of press an input method
 * produces — `isComposing: true`, and the legacy `keyCode: 229` that Safari and
 * some Chromium paths report instead — and then an ordinary Enter after the
 * text is committed. The journal file is read between them: the pinyin must
 * never appear in it, and the sentence must.
 *
 * Playwright's own `press` cannot set either flag, which is why the presses are
 * dispatched into the field from the page.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/ime-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Every file in the workspace carrier, by path (`ADR-0020`: the browser is a cache). */
const workspaceFiles = () =>
  page.evaluate(async () => {
    const databases = await indexedDB.databases();
    const name = databases.map((entry) => entry.name).find((entry) => entry?.includes('orgdown'));
    if (name === undefined) {
      return { error: `没有找到载体数据库：${JSON.stringify(databases)}` };
    }
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const store = db.transaction('files', 'readonly').objectStore('files');
    const keys = await new Promise((resolve, reject) => {
      const request = store.getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const files = {};
    for (const key of keys) {
      const value = await new Promise((resolve, reject) => {
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      files[String(key)] = typeof value === 'string' ? value : (value?.text ?? '');
    }
    return { files };
  });

/** The text of every journal bucket, joined — a capture is somewhere in here (`ADR-0007`). */
const journalText = async () => {
  const read = await workspaceFiles();
  if (read.error !== undefined) {
    throw new Error(read.error);
  }
  return Object.entries(read.files)
    .filter(([path]) => path.startsWith('journal/') && path.endsWith('.org'))
    .map(([, text]) => text)
    .join('\n');
};

/**
 * Press Enter in the composer the way an input method does.
 *
 * The flags are defined on the event itself: `isComposing` is a read-only
 * getter, and `keyCode` is not part of the constructor's dictionary everywhere,
 * so both are set as own properties before the event is dispatched. React reads
 * them through the native event it wraps.
 *
 * @param composer - The composer locator.
 * @param flags - Which shape of composing press to send.
 */
const pressEnterAsInputMethod = (composer, flags) =>
  composer.evaluate((element, flags) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    for (const [name, value] of Object.entries(flags)) {
      Object.defineProperty(event, name, { value });
    }
    element.dispatchEvent(event);
  }, flags);

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

/** The pinyin a person types before committing 间隔重复. */
const PINYIN = 'jiangechongfu';
const SENTENCE = '间隔重复';

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);

  const before = await journalText();
  check('演示工作区的日记文件读得到', before.length > 0);
  check('开始之前文件里没有这段拼音', !before.includes(PINYIN));

  const composer = page.getByLabel('写点什么');
  await composer.click();
  await composer.fill(PINYIN);

  /* 1. The standard flag: a composition is in progress. */
  await pressEnterAsInputMethod(composer, { isComposing: true });
  await page.waitForTimeout(900);

  check('正在拼写时按 Enter，拼音还留在输入框里', (await composer.inputValue()) === PINYIN);
  check('正在拼写时按 Enter，拼音没有被记下', !(await journalText()).includes(PINYIN));

  /* 2. The legacy flag: an input method consumed the press and says so with 229. */
  await pressEnterAsInputMethod(composer, { isComposing: false, keyCode: 229 });
  await page.waitForTimeout(900);

  check('输入法报 229 的 Enter 也不发送，拼音还在', (await composer.inputValue()) === PINYIN);
  check('输入法报 229 的 Enter 也没有留下拼音', !(await journalText()).includes(PINYIN));

  /* 3. The sentence, committed, then the same key — which this time is the box's. */
  await composer.fill(SENTENCE);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1400);

  const after = await journalText();
  check('上屏之后按 Enter，那张记录在文件里', after.includes(SENTENCE));
  check('文件里始终没有那段拼音', !after.includes(PINYIN));
  check('写完之后输入框是空的', (await composer.inputValue()) === '');
} finally {
  await browser.close();
}

if (failures.length > 0) {
  throw new Error(`输入法的 Enter 有 ${failures.length} 条落到了页面上：${failures.join('；')}`);
}

console.log('输入法上屏的那个 Enter 留在输入法里；真正记下的是那句话说出口的样子。');
