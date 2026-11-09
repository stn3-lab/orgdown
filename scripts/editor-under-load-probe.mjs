#!/usr/bin/env node
/**
 * What writing in a long note costs (`ADR-0219`, the editing half).
 *
 * The last two rounds measured reading: the index builders at 5,000 documents
 * and the reading screens at 2,000. This is the other half of the loop the
 * product is built around — "先打通采集与 **Org 编辑内核**" — and it is the half
 * where a cost is felt as *lag* rather than as a slow page: every keystroke goes
 * through the editor's own view (CodeMirror) with the live-preview decorations
 * on top, and a decoration pass that is linear in the document is linear per
 * keystroke.
 *
 * The probe builds a **5,000-line note** (about 250 KB of ordinary Org:
 * headings, paragraphs, lists, tables, links), opens it in the **packaged**
 * application, and measures three things a writer notices:
 *
 * 1. **opening it** — from the page being asked for to the text being on screen;
 * 2. **typing in it** — one short sentence is typed at the end of the document,
 *    and the measurement ends when those characters are on screen (six key
 *    events, so this is the cost of a burst of typing at the far end of a long
 *    file, not one character);
 * 3. **saving it** — `Cmd+Enter` is the editor's own save, and the measurement
 *    ends when the sentence is **in the file on disk**, which is what
 *    `ADR-0002` means by saved.
 *
 * The bound is a minute, because what it exists to catch is a note that cannot be
 * written in at all (a decoration pass that re-scans the document per keystroke,
 * a save that rewrites the whole history); the printed numbers are the record.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/editor-under-load-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-editor-load');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const origin = 'http://127.0.0.1:4317';
const notePath = join(workspace, 'notes/big-note.org');

/** How long lines the note has, and how long a screen or a save may take. */
const LINES = 5000;
const LIMIT_MS = 60_000;

/** A phrase near the top (so "opened" is visible at once) and near the bottom. */
const FIRST_MARKER = '第一段标记';
const LAST_MARKER = '末尾标记';

/** What the probe types, and then looks for in the file. */
const TYPED = '新写的一句';

/** One long note of ordinary Org, the kind a research file grows into. */
const buildNote = () => {
  const lines = ['#+TITLE: 长篇研究文稿', ''];
  for (let index = 1; index <= LINES; index += 1) {
    if (index % 25 === 1) {
      lines.push(`${'*'.repeat((Math.floor(index / 25) % 3) + 1)} 小节 ${index}`);
    } else if (index % 25 === 3) {
      lines.push(`  第 ${index} 行说了一件关于间隔重复与读书的事，还提到 [[orgdown://note/big-note][自己]] 与 #读书。`);
    } else if (index % 25 === 5) {
      lines.push(`- [ ] 第 ${index} 件小事`);
    } else if (index % 25 === 7) {
      lines.push('  | 甲 | 乙 |');
      lines.push('  | 1 | 2 |');
    } else if (index === 2) {
      lines.push(`${FIRST_MARKER}：这一篇很长，用来量一次输入要多久。`);
    } else if (index === LINES - 1) {
      lines.push(`${LAST_MARKER}`);
    } else {
      lines.push(`  第 ${index} 行：普通的正文。`);
    }
  }
  return `${lines.join('\n')}\n`;
};

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
writeFileSync(notePath, buildNote());

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-editor-load-data') },
});

/** Waits until the file on disk holds a phrase, and says how long that took. */
const savedWithin = async (phrase, started) => {
  while (Date.now() - started < LIMIT_MS) {
    if (readFileSync(notePath, 'utf8').includes(phrase)) {
      return Date.now() - started;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`保存之后文件里没有「${phrase}」`);
};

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

  await page.waitForTimeout(4000);
  console.log(`工作区：一篇 ${LINES} 行的文稿（${Math.round(buildNote().length / 1024)} KB）`);

  /* 1. Opening it: the page is asked for, and the text is on screen. */
  const openedAt = Date.now();
  await page.goto(`${origin}/notes/big-note`, { waitUntil: 'domcontentloaded' });
  await page.getByText(FIRST_MARKER, { exact: false }).first().waitFor({ timeout: LIMIT_MS });
  const opened = Date.now() - openedAt;
  console.log(`打开长文稿${' '.repeat(18)} ${String(opened).padStart(6)}ms`);

  /* 2. Typing at the end of it: the caret goes to the last line, then a burst. */
  /*
   * The click goes on a **line**, not on `.cm-content`: that element is as tall
   * as the whole document, so Playwright's scroll-into-view would put the
   * pointer somewhere in the middle of a five-thousand-line file before the
   * measurement even starts.
   */
  await page.locator('.cm-line:visible').first().click();
  /*
   * The editor owns the keyboard only once it has focus. A click that lands
   * while the page is still settling scrolls the page instead of moving the
   * caret, and the key press after it goes nowhere — so this waits for the
   * focus rather than assuming the click gave it.
   */
  await page.waitForFunction(
    () => document.activeElement?.classList.contains('cm-content') === true,
    undefined,
    { timeout: LIMIT_MS },
  );
  /*
   * The document's end, which is the macOS gesture for it (`Mod-ArrowDown`,
   * bound by the standard keymap `ADR-0220` restored). What is being measured is
   * typing where a writer actually is when a long note has grown — the bottom.
   */
  await page.keyboard.press('Meta+ArrowDown');
  /*
   * The editor scrolls itself to the caret, and it is **not** `.cm-scroller`
   * that scrolls here: CodeMirror sizes that element to the whole document and
   * the note page's own column does the scrolling (`overflow-y-auto`), which is
   * why the probe waits for the last line to be drawn rather than driving a
   * scrollbar of its own.
   */
  try {
    await page.getByText(LAST_MARKER, { exact: false }).first().waitFor({ timeout: LIMIT_MS });
  } catch (cause) {
    const editors = await page.locator('.cm-content').count();
    const tail = await page.locator('.cm-content').first().innerText();
    console.log(`诊断：编辑器 ${editors} 个，活动元素 ${await page.evaluate(() => document.activeElement?.className ?? '无')}`);
    console.log(`诊断：文件里有标记 ${readFileSync(notePath, 'utf8').includes(LAST_MARKER)}，屏幕最后一段 ${JSON.stringify(tail.slice(-120))}`);
    console.log(
      `诊断：可滚动容器 ${JSON.stringify(
        await page.evaluate(() =>
          [...document.querySelectorAll('*')]
            .filter((element) => element.scrollHeight > element.clientHeight + 50)
            .slice(0, 3)
            .map((element) => `${element.className}: ${element.scrollTop}/${element.scrollHeight}/${element.clientHeight}`),
        ),
      )}`,
    );
    throw cause;
  }
  const typedAt = Date.now();
  await page.keyboard.type(TYPED);
  await page.keyboard.press('Enter');
  await page.getByText(TYPED, { exact: false }).first().waitFor({ timeout: LIMIT_MS });
  const typed = Date.now() - typedAt;
  console.log(`在末尾输入一行${' '.repeat(14)} ${String(typed).padStart(6)}ms`);

  /* 3. Saving it: the editor's own save, measured to the bytes on disk. */
  const savedAt = Date.now();
  await page.keyboard.press('Meta+Enter');
  const saved = await savedWithin(TYPED, savedAt);
  console.log(`按 Cmd+Enter 保存到磁盘${' '.repeat(8)} ${String(saved).padStart(6)}ms`);

  // What is in the file is the sentence, once, at the end of the long note.
  const written = readFileSync(notePath, 'utf8');
  if (written.split(TYPED).length - 1 > 1) {
    throw new Error('这一句在文件里出现了不止一次。');
  }
  if (!written.endsWith('\n')) {
    throw new Error('保存之后文件不再以换行结尾。');
  }

  const slowest = Math.max(opened, typed, saved);
  console.log(
    `最慢的一步 ${slowest}ms（打开 ${opened}ms / 输入 ${typed}ms / 保存 ${saved}ms），全部在 ${LIMIT_MS}ms 以内`,
  );
} finally {
  await application.close();
}
