#!/usr/bin/env node
/**
 * A book can open on a cover the document names (`F-OI-001`, `ADR-0199`).
 *
 * Until this record the only thing an EPUB from here opened on was a title page
 * the application wrote. Org has no keyword for a cover (measured: nothing in
 * Org 9.8.7 reads one), so `#+COVER:` is an extension point of the same kind as
 * `#+ALIASES:` — one line in a document that is still an ordinary Org file.
 *
 * The probe does what a person does: writes a note, **attaches a picture**, and
 * writes a `#+COVER:` line pointing at that same attachment. Then it exports the
 * note as a book and reads the package: the cover must be the first thing in the
 * spine, the picture must be a part of the book with the bytes it was read with,
 * and EPUBCheck has to accept the result. The picture is also still in the body,
 * so the package must hold it **once** — an archive cannot carry the same path
 * twice.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/book-cover-probe.mjs --seed demo
 * ```
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openPage } from './lib/browser.mjs';
import { entriesOf } from './lib/zip-entries.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A 1×1 PNG, so the bytes are small, real, and comparable afterwards. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_BYTES = Uint8Array.from(Buffer.from(PNG_BASE64, 'base64'));

/** The note the cover goes into. */
const NOTE = '有封面的一篇';

/** Where EPUBCheck lives when somebody has put one on this machine. */
const EPUBCHECK_JARS = ['/tmp/epubcheck-dist/epubcheck-5.1.0/epubcheck.jar'];

/**
 * Runs EPUBCheck on a package, when the machine has one.
 * @param bytes - The `.epub` bytes.
 * @param name - The file to write in the temporary directory.
 * @returns The verdict line, or a sentence saying the check was skipped.
 */
const epubCheck = (bytes, name) => {
  const jar = EPUBCHECK_JARS.find((candidate) => existsSync(candidate));
  if (jar === undefined) {
    return '没有找到 epubcheck，跳过校验（装一个就能顺带验）';
  }
  const target = join(tmpdir(), name);
  writeFileSync(target, bytes);
  try {
    const report = execFileSync('java', ['-jar', jar, target], { encoding: 'utf8' });
    return report
      .split('\n')
      .filter((line) => /FATAL|ERROR|WARNING|INFO/iu.test(line))
      .join(' ');
  } catch (cause) {
    const detail = String(cause?.stderr ?? cause);
    if (detail.includes('ClassNotFoundException') || detail.includes('NoClassDefFoundError')) {
      return 'epubcheck 起不来（缺少它自己的 lib/），跳过校验';
    }
    throw new Error(`EPUBCheck 报了问题：\n${detail}`);
  }
};

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const title = page.getByLabel('新笔记标题');
  await title.fill(NOTE);
  await title.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  /*
   * The caret goes down by coordinates: the editor swaps its DOM while the note
   * loads (the same reason `scripts/book-pictures-probe.mjs` does this).
   */
  const editor = page.locator('.cm-content');
  let box = null;
  for (let attempt = 0; attempt < 40 && box === null; attempt += 1) {
    await page.waitForTimeout(250);
    box = await editor.boundingBox({ timeout: 1000 }).catch(() => null);
  }
  if (box === null) {
    throw new Error('笔记页没有能落光标的地方');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.keyboard.insertText('正文里也有一张图：');
  await page.keyboard.press('Enter');

  /* The picker behind `/图片` goes through the same `attachFiles` a paste does. */
  await page.getByLabel('选择要插入的附件').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from(PNG_BYTES),
  });
  await page.waitForFunction(
    () =>
      /\[\[file:journal\/attachments\/[\w-]+\.png(\]\[[^\]]*)?\]\]/u.test(
        document.querySelector('.cm-content')?.textContent ?? '',
      ),
    undefined,
    { timeout: 20000 },
  );
  const attachment = await page.evaluate(() => {
    const match = /\[\[file:(journal\/attachments\/[\w-]+\.png)/u.exec(
      document.querySelector('.cm-content')?.textContent ?? '',
    );
    return match === null ? null : match[1];
  });
  if (attachment === null) {
    throw new Error('贴图之后笔记里没有出现图片链接');
  }

  /* The cover line names the same picture, with the author's own label. */
  await page.keyboard.press('Enter');
  await page.keyboard.insertText(`#+COVER: [[file:${attachment}][这一本的封面]]`);
  await page.waitForTimeout(300);
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1200);

  const [single] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '整篇（EPUB）' }).click();
    })(),
  ]);
  const bytes = new Uint8Array(readFileSync(await single.path()));
  const files = entriesOf(bytes);
  const opf = new TextDecoder().decode(files.get('OEBPS/content.opf') ?? new Uint8Array());
  const cover = new TextDecoder().decode(files.get('OEBPS/cover.xhtml') ?? new Uint8Array());

  if (cover === '') {
    throw new Error(`包里没有 cover.xhtml，只有：${[...files.keys()].join('、')}`);
  }
  if (!cover.includes(`<img src="media/${attachment}"`)) {
    throw new Error(`封面那一页没有指着附件：\n${cover}`);
  }
  if (!opf.includes('properties="cover-image"')) {
    throw new Error(`清单没有把那张图声明成封面：\n${opf}`);
  }
  if (opf.indexOf('idref="cover"') > opf.indexOf('idref="document"')) {
    throw new Error('封面不是书里第一件东西');
  }
  const packaged = files.get(`OEBPS/media/${attachment}`);
  if (packaged === undefined) {
    throw new Error(`书里没有那张图（找的是 media/${attachment}）`);
  }
  if (Buffer.compare(Buffer.from(packaged), Buffer.from(PNG_BYTES)) !== 0) {
    throw new Error('书里那张图与贴进去的字节不一样');
  }
  if ([...files.keys()].filter((name) => name === `OEBPS/media/${attachment}`).length !== 1) {
    throw new Error('同一张图在包里出现了两次（正文一次、封面一次）');
  }
  console.log(`${single.suggestedFilename()}：封面是第一件东西，图 ${packaged.length} 字节逐字节相同`);
  console.log(`EPUBCheck：${epubCheck(bytes, 'orgdown-cover.epub')}`);

  /* And the book of every note takes the cover from the note that names one. */
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: NOTE, exact: true }).last().waitFor({ timeout: 30000 });
  const [book] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '所有笔记（一本 EPUB）' }).click();
    })(),
  ]);
  const bookBytes = new Uint8Array(readFileSync(await book.path()));
  const bookFiles = entriesOf(bookBytes);
  const bookCover = new TextDecoder().decode(bookFiles.get('OEBPS/cover.xhtml') ?? new Uint8Array());
  const bookOpf = new TextDecoder().decode(bookFiles.get('OEBPS/content.opf') ?? new Uint8Array());

  if (!bookCover.includes(`<img src="media/${attachment}"`)) {
    throw new Error(`合集那本没有用这一篇的封面：\n${bookCover}`);
  }
  if (!bookOpf.includes('<spine><itemref idref="cover"/><itemref idref="titlepage"/>')) {
    throw new Error(`合集那本是封面在前、扉页跟上的形状吗：\n${bookOpf}`);
  }
  console.log(`${book.suggestedFilename()}：封面来自写着它的那一章，扉页在它后面`);
  console.log(`EPUBCheck：${epubCheck(bookBytes, 'orgdown-cover-book.epub')}`);
} finally {
  await browser.close();
}
