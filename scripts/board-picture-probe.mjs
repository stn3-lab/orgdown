#!/usr/bin/env node
/**
 * A picture on a workbench (`F-OE-008` US5, `ADR-0251`).
 *
 * The canvas has held notes and journal entries since `ADR-0127` — material the
 * board's **text** points at — and a mood board is mostly pictures: a screenshot,
 * a colour sample, a diagram. The rule is the same one the whole workbench is
 * built on (`ADR-0132`: the canvas cannot show something the document does not
 * say), so putting a picture on a board means writing `[[file:…]]` into the
 * board's own note, which is also exactly what pasting a file into any note does.
 *
 * This probe measures that loop in a real browser: it opens the demo board's
 * note, inserts a picture through the editor's own file picker, saves, opens the
 * workbench, and reads the card. What it checks is the three things that would be
 * invisible otherwise:
 *
 * * the card exists at all — a `file:` link is not a document reference, so the
 *   canvas used to ignore it;
 * * it is drawn as a **picture**, with the name the link gave it, rather than as
 *   an excerpt of a file name;
 * * a card that is not a picture is still a document card, so the change did not
 *   turn the canvas into a different thing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/board-picture-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A 1×1 PNG, so the bytes are small, real and drawable. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_BYTES = Uint8Array.from(Buffer.from(PNG_BASE64, 'base64'));

/** The demo workspace's own workbench, and the material it already holds. */
const BOARD = '技术调研';
const EXISTING = '间隔重复';
const PICTURE = '白板截图.png';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes/${encodeURIComponent(BOARD)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /*
   * The caret goes down by coordinates, because the editor keeps swapping its
   * DOM while the note loads (the same reason the other editor probes do).
   */
  const editor = page.locator('.cm-content');
  let box = null;
  for (let attempt = 0; attempt < 40 && box === null; attempt += 1) {
    await page.waitForTimeout(250);
    box = await editor.boundingBox({ timeout: 1000 }).catch(() => null);
  }
  if (box === null) {
    throw new Error('文稿页没有能落光标的地方');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');

  /*
   * The file picker rather than a synthetic paste: it goes through the same
   * `attachFiles` a paste and a drop do (`ADR-0080`), and a browser that refuses
   * to let a script build a clipboard event cannot make the probe lie.
   */
  await page.getByLabel('选择要插入的附件').setInputFiles({
    name: PICTURE,
    mimeType: 'image/png',
    buffer: Buffer.from(PNG_BYTES),
  });
  await page.waitForFunction(
    () =>
      /\[\[file:journal\/attachments\/[\w-]+\.png\]\[[^\]]+\]\]/u.test(
        document.querySelector('.cm-content')?.textContent ?? '',
      ),
    undefined,
    { timeout: 20000 },
  );
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1200);

  await page.goto(
    `${base}/notes/${encodeURIComponent(BOARD)}?view=canvas`,
    { waitUntil: 'domcontentloaded' },
  );
  await page.waitForTimeout(2000);

  /* The card says it is a picture, carries the link's name, and draws it. */
  const label = page.getByText(PICTURE, { exact: true });
  await label.waitFor({ timeout: 30000 });
  const picture = page.getByAltText(PICTURE);
  await picture.waitFor({ timeout: 15000 });
  const kind = page.getByText('图片', { exact: true });
  if ((await kind.count()) === 0) {
    throw new Error('画布上那张卡没有说它是图片');
  }
  const source = await picture.getAttribute('src');
  if (source === null || !source.startsWith('blob:')) {
    throw new Error(`那张图不是从工作区画出来的：${String(source)}`);
  }

  /* And a document card is still a document card. */
  const document = page.getByRole('link', { name: EXISTING, exact: true });
  if ((await document.count()) === 0) {
    throw new Error('原来那张文稿卡不见了');
  }

  console.log(`把「${PICTURE}」插进文稿之后，画布上多了一张卡：`);
  console.log(`  图片 · ${PICTURE} · <img src="${source}">`);
  console.log(`同一张画布上，文稿卡「${EXISTING}」还在（它仍然是文档卡）。`);
} finally {
  await browser.close();
}
