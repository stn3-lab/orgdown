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
 * Two doors, because they are two code paths: a **paste** is caught by the
 * composer's own handler (the browser would otherwise type a file name into the
 * text) and a **drop** is caught by the surface's drop zone.
 *
 * The paste is a **real** one: a PNG is put on the clipboard with
 * `navigator.clipboard.write` and `⌘V` is pressed, so the event the application
 * receives is the event a person's paste sends. A synthetic
 * `dispatchEvent('paste', …)` does *not* work and the reason is worth keeping:
 * Playwright builds a plain `Event` rather than a `ClipboardEvent`, so the
 * handler's `event.clipboardData` is `undefined` (`TypeError: Cannot read
 * properties of undefined (reading 'files')` — which is what this probe printed
 * before it went to the clipboard instead).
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

  /* 1. Paste a picture into the composer, the way a person does. */
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const onClipboard = await page.evaluate(async (base64) => {
    try {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) }),
      ]);
      return 'written';
    } catch (error) {
      return `failed: ${String(error)}`;
    }
  }, PNG_BASE64);
  check('把一张图放进剪贴板', onClipboard === 'written', onClipboard);

  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.press('Meta+V');
  await page.waitForTimeout(1500);

  const drafted = await composer.inputValue();
  check(
    '粘贴之后框里是链接，不是文件名',
    /\[\[file:journal\/attachments\/[^\]]+\]\[[^\]]+\]\]/u.test(drafted),
    drafted,
  );

  await page.keyboard.press('Enter');
  await page.waitForTimeout(1400);

  const afterPaste = await workspaceFiles();
  const pasted = Object.values(afterPaste.text).join('\n');
  check(
    '粘贴的字节也进了 journal/attachments/',
    afterPaste.blobs.some((path) => path.startsWith('journal/attachments/')),
    JSON.stringify(afterPaste.blobs),
  );
  check(
    '条目里留下的是那条链接',
    /\[\[file:journal\/attachments\/[^\]]+\]\[[^\]]+\]\]/u.test(pasted),
    pasted.slice(-200),
  );

  /* 2. Drop a file on the timeline: one entry per file, named after it. */
  const beforeDrop = await workspaceFiles();
  /*
   * The drop handlers live on the timeline's own root (`useFileDrop` is spread
   * onto it), so the event has to be aimed below it and left to bubble: a
   * dispatch on an ancestor would never reach a handler on a descendant, and a
   * selector built from class names broke the first time the shell changed
   * shape. `[data-journal-layout]` is the page's own hook, and it is inside the
   * root the handlers are on.
   */
  const surface = page.locator('[data-journal-layout]').first();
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
  check('随记上画得出来', (await page.locator('img').count()) > 0);

  /* 3. A file the box will not take says so, and stores nothing. */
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

console.log('粘贴与拖放落的是同一处：字节进 journal/attachments/，文字里留下能点开它的链接。');
