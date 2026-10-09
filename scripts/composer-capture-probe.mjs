#!/usr/bin/env node
/**
 * The composer: type, press Enter, and the entry is in the file (`F-CI-001`).
 *
 * The fastest door into OrgDown is the box that already has the caret when the
 * application opens — "丢给我就好，我帮你记住" (`docs/product/inbox.md`). What that
 * promise costs is measured here, in the only place it can be: after the
 * keystroke, the **carrier** is read and the new lines are looked at.
 *
 * The carrier is IndexedDB in a browser run (`ADR-0020`: the browser is a cache
 * and says so, the granted folder is the sovereign one), and it holds the same
 * Org text a folder would. Reading it is what makes this probe a walk of the
 * path rather than a look at the screen: the screen is asked afterwards, to see
 * that the two agree.
 *
 * Three rules it holds:
 *
 * * a line typed and Entered lands as **one entry**, with its own heading, its
 *   clock, `:ID:` and `:CREATED:` — the shape every other door writes
 *   (`ADR-0007`);
 * * `Shift+Enter` adds a line to the same entry rather than filing a second one,
 *   which is the difference between writing a paragraph and writing a list;
 * * it survives a reload, because a capture that evaporates is worse than no
 *   capture at all.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/composer-capture-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/**
 * Every file in the workspace carrier, by path.
 *
 * The database is the one the browser carrier opens; a run that had been granted
 * a folder would keep its text elsewhere, which is why the probe says so rather
 * than reporting an empty workspace as a passing test.
 *
 * @returns The paths and their text.
 */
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

/** The journal buckets only: a capture writes there (`ADR-0007`). */
const journals = async () => {
  const read = await workspaceFiles();
  if (read.error !== undefined) {
    throw new Error(read.error);
  }
  return Object.fromEntries(
    Object.entries(read.files).filter(([path]) => path.startsWith('journal/') && path.endsWith('.org')),
  );
};

/** The text of every journal bucket, joined — a capture is somewhere in here. */
const journalText = async () => Object.values(await journals()).join('\n');

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  };
};

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);

  const before = await journals();
  check('演示工作区的日记文件读得到', Object.keys(before).length > 0, JSON.stringify(Object.keys(before)));

  /* 1. One line, Entered: one entry, in the file, in the shape every door writes. */
  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type('- [ ] 探针记下的一件事 #探针');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const written = await journalText();
  check('键入的那一行在文件里', written.includes('探针记下的一件事'), '没找到');
  check('它带着标签', written.includes('#探针'));
  check('它是一条列表项，勾选框还在', /- \[ \] 探针记下的一件事 #探针/u.test(written));
  check(
    '它有自己的标题与时刻',
    /^\*\* \d{2}:\d{2} .*探针记下的一件事 #探针$/mu.test(written),
    '标题行不是 `** HH:MM 那句话`',
  );
  check('它带着自己的 ID', /\n\s*:ID: [\w-]+/u.test(written));
  check('它带着写入的时间戳', /\n\s*:CREATED: 20\d\d-\d\d-\d\dT[\d:.]+Z/u.test(written));

  // The screen agrees with the file: the card is on the timeline.
  check('时间线上看得到它', await page.getByText('探针记下的一件事').first().isVisible());

  /* 2. Shift+Enter adds a line to the same entry, rather than filing another. */
  await composer.click();
  await page.keyboard.type('第一行');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('第二行');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const twoLines = await journalText();
  /*
   * A journal entry is a heading and its body (`ADR-0007`): the first line is
   * the heading and what follows is the entry. So two lines typed with a
   * `Shift+Enter` between them are one entry whose heading is 第一行 and whose
   * body is 第二行 — not two entries, which is what plain Enter would make.
   */
  check(
    'Shift+Enter 的换行在同一张卡片里',
    /\*\* \d{2}:\d{2} 第一行\n(?:[\s\S]*?\n)?\s+第二行/u.test(twoLines),
    '两行不在同一个条目里',
  );
  check(
    '它不是两条条目',
    (twoLines.match(/第一行/gu) ?? []).length === 1 && (twoLines.match(/第二行/gu) ?? []).length === 1,
  );

  /* 3. It is still there after a reload. */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  const after = await journalText();
  check('刷新之后文件里还在', after.includes('探针记下的一件事') && after.includes('第二行'));
  check('刷新之后时间线上还在', await page.getByText('探针记下的一件事').first().isVisible());
} finally {
  await browser.close();
}

if (failures.length > 0) {
  throw new Error(`在输入框里记东西有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('输入框落笔的那几行，与命令行写下的条目是同一个形状。');
