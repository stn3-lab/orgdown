#!/usr/bin/env node
/**
 * A note's pictures travel with the note book (`F-OI-001`, `ADR-0191`).
 *
 * The diary book has packed its photographs since `ADR-0154` and the Word export
 * since `ADR-0085`; the **note** book asked `exportBookToEpub` for a book and
 * forgot to hand it a reader for attachments, so a photograph arrived as a file
 * name — the same document answering the same question two ways.
 *
 * The probe does what a person does: write a note, **paste a picture into it**,
 * then export 「所有笔记（一本 EPUB）」, catch the download and read the package —
 * the picture must be a part of the book, byte for byte, and the chapter must
 * point at that part. When `epubcheck` is installed it also runs on the result,
 * because a book whose pictures are packaged wrongly is a book some readers
 * refuse.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/book-pictures-probe.mjs --seed demo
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

/** The note the picture goes into. */
const NOTE = '带图的一篇';

/**
 * Where EPUBCheck lives when somebody has put one on this machine.
 *
 * The distribution's own jar, run from its own directory: EPUBCheck loads
 * helpers from `lib/` beside it, so the bare jar is not a checker.
 */
const EPUBCHECK_JARS = ['/tmp/epubcheck-dist/epubcheck-5.1.0/epubcheck.jar'];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const title = page.getByLabel('新笔记标题');
  await title.fill(NOTE);
  await title.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  /*
   * The editor keeps swapping its DOM while the note loads, so the caret is put
   * down by coordinates (the same reason `scripts/short-window-probe.mjs` does).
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
  await page.keyboard.insertText('一段话，然后一张图：');
  await page.keyboard.press('Enter');

  /*
   * The file picker behind `/图片` (`ADR-0081`) rather than a synthetic paste:
   * it goes through the same `attachFiles` a paste and a drop do (`ADR-0080`),
   * and a browser that refuses to let a script build a clipboard event cannot
   * make the probe lie about the application.
   */
  await page.getByLabel('选择要插入的附件').setInputFiles({
    name: 'shot.png',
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
  const link = await page.evaluate(() => {
    const match = /\[\[file:(journal\/attachments\/[\w-]+\.png)(\]\[[^\]]*)?\]\]/u.exec(
      document.querySelector('.cm-content')?.textContent ?? '',
    );
    return match === null ? null : match[1];
  });
  if (link === null) {
    throw new Error('粘贴之后笔记里没有出现图片链接');
  }

  /*
   * The book belongs to the **list**, so the note has to be saved and the list
   * opened: the editor saves on blur or `Cmd/Ctrl+Enter`, and the export reads
   * the workspace rather than the editor's draft.
   */
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1200);
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  /*
   * The list row, not the window's tab for the note — both are links with the
   * note's name, and the row is the one the list's own menu belongs to.
   */
  await page.getByRole('link', { name: NOTE, exact: true }).last().waitFor({ timeout: 30000 });

  /* The book, as the notes list writes it. */
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '所有笔记（一本 EPUB）' }).click();
    })(),
  ]);
  const bytes = new Uint8Array(readFileSync(await download.path()));
  const files = entriesOf(bytes);

  const packaged = `OEBPS/media/${link}`;
  const picture = files.get(packaged);
  if (picture === undefined) {
    throw new Error(
      `书里没有那张图（找的是 ${packaged}，包里有：${[...files.keys()].join('、')}）`,
    );
  }
  if (Buffer.compare(Buffer.from(picture), Buffer.from(PNG_BYTES)) !== 0) {
    throw new Error('书里的图与粘贴进去的字节不一样');
  }

  /*
   * Some chapter must point at the part. Which one depends on where the note
   * sorts in the book, so the search is over all of them rather than over the
   * first — a check that assumed an order would fail for a reason that has
   * nothing to do with pictures.
   */
  const chapters = [...files.entries()].filter(([name]) =>
    /^OEBPS\/chapter-\d+\.xhtml$/u.test(name),
  );
  const pointing = chapters.filter(([, content]) =>
    new TextDecoder().decode(content).includes(`src="media/${link}"`),
  );
  if (pointing.length === 0) {
    throw new Error(
      `没有任何一章指向书里那张图（${link}）：\n${chapters
        .map(([name, content]) => `${name}: ${new TextDecoder().decode(content).slice(0, 400)}`)
        .join('\n')}`,
    );
  }

  console.log(`${download.suggestedFilename()}：${files.size} 个文件`);
  console.log(`粘贴的图成了书里的一部分：${packaged}（${picture.length} 字节，逐字节相同）`);
  console.log(`${pointing[0][0]} 指着它：src="media/${link}"`);

  /* A book with a badly packaged picture is a book some readers refuse. */
  const jar = EPUBCHECK_JARS.find((candidate) => existsSync(candidate));
  if (jar === undefined) {
    console.log('没有找到 epubcheck，跳过校验（装一个就能顺带验）');
  } else {
    const target = join(tmpdir(), 'orgdown-notes-book.epub');
    writeFileSync(target, bytes);
    try {
      const report = execFileSync('java', ['-jar', jar, target], { encoding: 'utf8' });
      const verdict = report
        .split('\n')
        .filter((line) => /FATAL|ERROR|WARNING|INFO/iu.test(line))
        .join(' ');
      console.log(`EPUBCheck：${verdict}`);
    } catch (cause) {
      /*
       * A checker that could not start is not a book that failed: say so and
       * leave the picture as what this probe measured.
       */
      const detail = String(cause?.stderr ?? cause);
      if (detail.includes('ClassNotFoundException') || detail.includes('NoClassDefFoundError')) {
        console.log('epubcheck 起不来（缺少它自己的 lib/），跳过校验');
      } else {
        throw new Error(`EPUBCheck 报了问题：\n${detail}`);
      }
    }
  }
} finally {
  await browser.close();
}
