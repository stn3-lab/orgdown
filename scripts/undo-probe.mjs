#!/usr/bin/env node
/**
 * One chord, back to before (`F-OE-016`, and every record that says "one
 * `Cmd+Z` takes the whole write back").
 *
 * The capture kernel is the first thing this product has to get right, and its
 * central promise is not that something can be written but that it can be
 * **taken back**: the journal keeps one undo stack per carrier, a write is one
 * step in it, and `⌘Z` is registered as a command on the page. What no test had
 * asked is whether the chord reaches that stack from the places a reader is
 * actually standing — in particular with the caret still in the composer, which
 * is where it is after pressing Enter, and where a browser would happily undo
 * the *text* instead of the write.
 *
 * So this probe writes and unwrites, in the packaged application, checking the
 * **file** each time (the text is the truth, `ADR-0002`):
 *
 * 1. write an entry → the file has it;
 * 2. `⌘Z` → the file does not, and neither does the screen;
 * 3. `⌘⇧Z` → it is back;
 * 4. tick an entry's checkbox → the file says `[X]`;
 * 5. `⌘Z` → the file says `[ ]` again;
 * 6. type half a sentence (not submitted) and press `⌘Z` → the **field** takes
 *    back its own characters and the committed entry stays in the file, which is
 *    the difference between "the box owns the chord while there is text in it"
 *    and "the workspace owns it while the box is empty" (`ADR-0222`).
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/undo-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-undo');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

const day = new Date();
const dayName = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
const bucket = join(workspace, 'journal', String(day.getFullYear()), `${dayName}.org`);

/** What the probe writes, and what it then takes back. */
const TYPED = '一条会被退回的记录';
const CHECKBOX = '- [ ] 一件事';

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'journal', String(day.getFullYear())), { recursive: true });
writeFileSync(
  bucket,
  [
    `#+TITLE: ${dayName}`,
    '',
    `* ${dayName}`,
    '** 09:00 undo-entry',
    '  :PROPERTIES:',
    '  :ID: undo-entry',
    `  :CREATED: ${dayName}T01:00:00.000Z`,
    `  :UPDATED: ${dayName}T01:00:00.000Z`,
    '  :END:',
    '  这条记录里有一件事：',
    `  ${CHECKBOX}`,
    '',
  ].join('\n'),
);

/**
 * Everything the workspace's journal holds, whichever bucket it landed in.
 *
 * Which file a **new** entry goes to is the workspace's granularity (a weekly
 * workspace writes to the week's first day, `ADR-0007`), and the probe is about
 * the promise being kept, not about which of the two names it was written under.
 *
 * @returns The concatenated text of every file under `journal/`.
 */
const journalText = () => {
  const root = join(workspace, 'journal');
  const walk = (at) =>
    readdirSync(at)
      .sort()
      .flatMap((name) => {
        const path = join(at, name);
        return statSync(path).isDirectory() ? walk(path) : [readFileSync(path, 'utf8')];
      });
  return walk(root).join('\n');
};

/** Waits until the journal says something (or stops saying it), and how long that took. */
const fileSays = async (phrase, wanted) => {
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    if (journalText().includes(phrase) === wanted) {
      return Date.now() - started;
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  throw new Error(`文件里「${phrase}」${wanted ? '没有出现' : '没有被退回'}`);
};

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-undo-data') },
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

  await page.waitForTimeout(4000);
  await page.goto('http://127.0.0.1:4317/timeline', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('写点什么').waitFor({ timeout: 30_000 });

  /* 1. Write an entry, and wait for the file to have it. */
  const wrote = Date.now();
  await page.getByLabel('写点什么').click();
  await page.keyboard.type(TYPED);
  await page.keyboard.press('Enter');
  const wroteTook = await fileSays(TYPED, true);
  console.log(`写入一条记录${' '.repeat(20)} ${String(Date.now() - wrote).padStart(6)}ms  ← 文件里有了（落盘 ${wroteTook}ms）`);
  /*
   * The box keeps the words until it can file them (`JournalComposer.submit`),
   * so an empty box is the state right after a submit — and the state the chord
   * rule is about. Waiting for it is what the reader does too.
   */
  await page.waitForFunction(() => {
    const box = document.querySelector('textarea[aria-label="写点什么"]');
    return box === null || box.value === '';
  });

  /*
   * 2. The caret is still in the composer — exactly where it is after pressing
   * Enter — and this is where a browser would undo the text rather than the
   * write. What is checked is the file.
   */
  const undone = Date.now();
  await page.keyboard.press('Meta+Z');
  const undoneTook = await fileSays(TYPED, false);
  console.log(`⌘Z 退回（光标还在书写框）${' '.repeat(9)} ${String(Date.now() - undone).padStart(6)}ms  ← 文件里没了（${undoneTook}ms）`);
  if ((await page.getByText(TYPED, { exact: false }).count()) > 0) {
    throw new Error('文件退回了，但屏幕上还留着这一条。');
  }

  /* 3. And forward again. */
  const redone = Date.now();
  await page.keyboard.press('Meta+Shift+Z');
  await fileSays(TYPED, true);
  console.log(`⌘⇧Z 重做${' '.repeat(24)} ${String(Date.now() - redone).padStart(6)}ms  ← 文件里又有了`);

  /* 4. A different write: ticking the entry's own checkbox. */
  const ticked = Date.now();
  await page.getByLabel('切换任务状态').first().click();
  await fileSays('- [X] 一件事', true);
  console.log(`勾选一件待办${' '.repeat(19)} ${String(Date.now() - ticked).padStart(6)}ms  ← 文件里写着 [X]`);

  /* 5. One chord takes that back too. */
  const unticked = Date.now();
  await page.keyboard.press('Meta+Z');
  await fileSays('- [ ] 一件事', true);
  console.log(`⌘Z 退回这次勾选${' '.repeat(17)} ${String(Date.now() - unticked).padStart(6)}ms  ← 文件里又是 [ ]`);

  /*
   * 6. The chord while the writer is still typing (`ADR-0222`).
   *
   * Half a sentence in the box and no submission: `⌘Z` belongs to the field,
   * and the write that is already in the file must not be touched. Before this
   * rule the opposite happened — measured — and the entry the box was *not*
   * about came out of the workspace.
   */
  const composer = page.getByLabel('写点什么');
  const halfTyped = '打到一半的文字';
  await composer.click();
  await page.keyboard.type(halfTyped);
  const inField = Date.now();
  await page.keyboard.press('Meta+Z');
  await page.waitForTimeout(500);
  const afterUndo = await composer.inputValue();
  console.log(`⌘Z 退回书写框里的字${' '.repeat(13)} ${String(Date.now() - inField).padStart(6)}ms  ← 「${halfTyped}」变成「${afterUndo}」`);
  if (afterUndo.length >= halfTyped.length) {
    throw new Error(`书写框里的字没有被退回：还是「${afterUndo}」`);
  }
  if (!journalText().includes(TYPED)) {
    throw new Error('书写框里有字时按 ⌘Z，把已经写进文件的那一条也撤掉了。');
  }
} finally {
  await application.close();
}
