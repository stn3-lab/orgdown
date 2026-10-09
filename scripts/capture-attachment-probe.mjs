#!/usr/bin/env node
/**
 * The file-shaped capture: drop a file, and be told when it is refused
 * (`F-CI-002`, `F-CI-003`).
 *
 * A screenshot is a thought with a shape, and the promise is that it lands
 * **beside the words** rather than in them: the bytes go to
 * `journal/attachments/`, the entry holds a `[[file:…]]` link, and the card
 * draws the picture (`ADR-0080`). What has never been measured is the whole
 * path — the file the browser hands over, the bytes in the carrier, the link in
 * the Org text, and the sentence said when a file is refused (`ADR-0145`).
 *
 * The **drop** door is walked here, end to end, against the carrier. The
 * **paste** door cannot be walked this way, and the reason is measured rather
 * than assumed: Playwright's `dispatchEvent('paste', …)` builds a plain `Event`
 * rather than a `ClipboardEvent`, so the application's handler reads
 * `event.clipboardData` and finds `undefined` — `TypeError: Cannot read
 * properties of undefined (reading 'files')`, which is what this probe printed
 * when it tried. That half is covered by the composer's own tests
 * (`features/attachment-paste`, `src/pages/JournalPage.attachments.test.tsx`),
 * which is named here instead of being quietly missing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/capture-attachment-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A one-pixel PNG, so the "image" is a real image to every reader of it. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/* A handler that throws is a silent failure on screen, so the probe hears it. */
page.on('pageerror', (error) => console.log(`  ! 页面报错：${String(error).slice(0, 200)}`));

/** Every file in the carrier, by path. */
const workspaceFiles = () =>
  page.evaluate(async () => {
    const databases = await indexedDB.databases();
    const name = databases.map((entry) => entry.name).find((entry) => entry?.includes('orgdown'));
    if (name === undefined) {
      return { error: 'no carrier database' };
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
    const out = { text: {}, blobs: [] };
    for (const key of keys) {
      const value = await new Promise((resolve, reject) => {
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (typeof value === 'string' || typeof value?.text === 'string') {
        out.text[String(key)] = typeof value === 'string' ? value : value.text;
      } else {
        out.blobs.push(String(key));
      }
    }
    return out;
  });

/** Hands the page a `DataTransfer` carrying one file. */
const transferWith = (name, type) =>
  page.evaluateHandle(
    async ({ name, type, base64 }) => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], name, { type }));
      return transfer;
    },
    { name, type, base64: PNG_BASE64 },
  );

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);

  /* 1. Drop a file on the timeline: one entry per file, named after it. */
  const beforeDrop = await workspaceFiles();
  /*
   * The drop handlers live on the timeline's own root (`useFileDrop` is spread
   * onto it), so the event has to be aimed there: dispatching on an ancestor
   * would never reach a handler on a descendant.
   */
  const surface = page.locator('div.relative.min-h-full.bg-bg-base').first();
  const dropTransfer = await transferWith('drop-probe.png', 'image/png');
  await surface.dispatchEvent('dragenter', { dataTransfer: dropTransfer });
  await surface.dispatchEvent('dragover', { dataTransfer: dropTransfer });
  await surface.dispatchEvent('drop', { dataTransfer: dropTransfer });
  await page.waitForTimeout(1500);

  const afterDrop = await workspaceFiles();
  const written = Object.entries(afterDrop.text)
    .map(([path, text]) => ({ path, text, was: beforeDrop.text[path] ?? '' }))
    .filter((file) => file.text !== file.was);
  const dropped = written.map((file) => file.text).join('\n');

  check(
    '拖进来的字节进 journal/attachments/',
    afterDrop.blobs.some((path) => path.startsWith('journal/attachments/')),
    JSON.stringify(afterDrop.blobs),
  );
  check(
    '记录里留下的是能点开它的链接',
    // With the original name as the label, which is what a reader sees.
    /\[\[file:journal\/attachments\/[^\]]+\]\[[^\]]+\]\]/u.test(dropped),
    dropped.slice(-200),
  );
  check(
    '记录带着原来的文件名',
    dropped.includes('drop-probe.png'),
    dropped.slice(-200),
  );
  check('时间线上画得出来', (await page.locator('img').count()) > 0);

  /* 2. A file the box will not take says so, and stores nothing. */
  const beforeRefusal = await workspaceFiles();
  const refused = await transferWith('probe.zip', 'application/zip');
  await surface.dispatchEvent('dragenter', { dataTransfer: refused });
  await surface.dispatchEvent('dragover', { dataTransfer: refused });
  await surface.dispatchEvent('drop', { dataTransfer: refused });
  await page.waitForTimeout(1200);

  const afterRefusal = await workspaceFiles();
  check(
    '不收的类型一个字节都不落',
    afterRefusal.blobs.length === beforeRefusal.blobs.length &&
      Object.keys(afterRefusal.text).length === Object.keys(beforeRefusal.text).length,
  );
  check(
    '并且当场说明不收（`ADR-0145`）',
    (await page.getByText(/没有收下「probe\.zip」/u).count()) > 0,
  );
} finally {
  await browser.close();
}

if (failures.length > 0) {
  throw new Error(`带文件的采集有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('拖进来的文件与粘贴落的是同一处：字节进 journal/attachments/，文字里留下能点开它的链接。');
