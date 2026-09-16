#!/usr/bin/env node
/**
 * What a workspace with a few thousand documents costs on screen (`ADR-0219`).
 *
 * `ADR-0219` measured the **pure** layer at 5,000 documents — every index
 * builder 0–2 ms — and named the question it did not answer: whether the
 * *screens* still work when the workspace is that size. A second brain
 * accumulates, so this is the ordinary future state of somebody's folder, and
 * the ways it can fail are not visible in a unit test: a list that reads every
 * file through the carrier before it can draw, a stream that reparses a bucket
 * per entry, a search that answers from a scan.
 *
 * The probe builds a workspace of **1,000 notes and 1,000 journal entries**
 * (2,000 documents, one bucket file), opens the **packaged** application on it,
 * and prints how long each screen takes to say the true thing:
 *
 * * the timeline, until one entry's own text is on screen;
 * * the notes list, until it states how many notes it has;
 * * search, until a phrase only one note carries comes back.
 *
 * It fails when a screen does not arrive within a minute, or when it arrives
 * saying something untrue (a count that is not the workspace's, a search that
 * answers the wrong note). The numbers it prints are the point: they are the
 * first measurements of this size in the real window, and the next change that
 * makes a list quadratic has to move them.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/large-workspace-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-large-workspace');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** How many of each: 2,000 documents in total. */
const NOTES = 1000;
const ENTRIES = 1000;

/** Two phrases only one document carries, so a hit cannot be a coincidence. */
const ENTRY_MARKER = '独角兽-500';
const NOTE_MARKER = '独角兽-777';

/** How long a screen may take before this counts as broken. */
const LIMIT_MS = 60_000;

const pad = (value, width = 4) => String(value).padStart(width, '0');
const now = new Date();
const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const year = String(now.getFullYear());

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
mkdirSync(join(workspace, 'journal', year), { recursive: true });

for (let index = 1; index <= NOTES; index += 1) {
  writeFileSync(
    join(workspace, 'notes', `note-${pad(index)}.org`),
    [
      `#+TITLE: 笔记 ${index}`,
      '',
      `* 摘要`,
      `这是第 ${index} 篇笔记，关于间隔重复、读书与复盘。`,
      index === 777 ? `罕见的词：${NOTE_MARKER}` : '正文里没有别的特别之处。',
      '',
      `* 待办`,
      `- [ ] ${index === 42 ? '给自己留一件要做的事' : `第 ${index} 件小事`}`,
      '',
      `* 引用`,
      `[[orgdown://note/note-${pad((index % NOTES) + 1)}][下一篇]]`,
      '',
    ].join('\n'),
  );
}

const bucket = [
  `#+TITLE: ${day}`,
  '',
  `* ${day}`,
  ...Array.from({ length: ENTRIES }, (_, offset) => {
    const index = offset + 1;
    const id = `entry-${pad(index)}`;
    return [
      `** 09:${pad(index % 60, 2)} ${id}`,
      '   :PROPERTIES:',
      `   :ID: ${id}`,
      `   :CREATED: ${day}T01:00:00.000Z`,
      `   :UPDATED: ${day}T01:00:00.000Z`,
      '   :END:',
      `  第 ${index} 条记录，提到 #读书。${index === 500 ? `罕见的词：${ENTRY_MARKER}` : ''}`,
    ].join('\n');
  }),
  '',
].join('\n');
writeFileSync(join(workspace, 'journal', year, `${day}.org`), bucket);

/**
 * Measures one screen: from the moment the reader acts to the moment the screen
 * says the true thing.
 *
 * @param page - The window.
 * @param what - The screen, for the line printed.
 * @param act - What the reader did (open the page, type the query).
 * @param text - The thing that must be on screen when it is done.
 * @returns How long that took, in milliseconds.
 */
const measure = async (page, what, act, text) => {
  const started = Date.now();
  await act();
  await page.getByText(text, { exact: false }).first().waitFor({ timeout: LIMIT_MS });
  const took = Date.now() - started;
  console.log(`${what.padEnd(28)} ${String(took).padStart(6)}ms  ← 「${text}」`);
  return took;
};

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-large-workspace-data') },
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
  console.log(`工作区：${NOTES} 篇笔记 + ${ENTRIES} 条记录（一个桶文件），共 ${NOTES + ENTRIES} 份文档`);

  const origin = 'http://127.0.0.1:4317';

  /* 1. The timeline: one bucket file with a thousand entries. */
  const timelineTook = await measure(
    page,
    '时间线（1000 条）',
    () => page.goto(`${origin}/timeline`, { waitUntil: 'domcontentloaded' }),
    ENTRY_MARKER,
  );

  /* 2. The notes list: it reads one file per note to know their titles. */
  const notesTook = await measure(
    page,
    '笔记列表（1000 篇）',
    () => page.goto(`${origin}/notes`, { waitUntil: 'domcontentloaded' }),
    `${NOTES} 篇`,
  );

  /* 3. Search: a phrase in exactly one note, through the real search box. */
  await page.goto(`${origin}/timeline`, { waitUntil: 'domcontentloaded' });
  // The box is behind the toolbar's own control, so the probe opens search the
  // way a person does rather than by knowing the field's label.
  await page.getByRole('button', { name: '搜索', exact: true }).waitFor({ timeout: LIMIT_MS });
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await page.getByLabel('搜索工作区').first().waitFor({ timeout: LIMIT_MS });
  const searchTook = await measure(
    page,
    '搜索（2000 份文档）',
    async () => {
      await page.getByLabel('搜索工作区').first().fill(NOTE_MARKER);
      await page.getByLabel('搜索工作区').first().press('Enter');
    },
    '笔记 777',
  );

  const slowest = Math.max(timelineTook, notesTook, searchTook);
  console.log(
    `最慢的一屏 ${slowest}ms（时间线 ${timelineTook}ms / 笔记 ${notesTook}ms / 搜索 ${searchTook}ms）` +
      `，全部在 ${LIMIT_MS}ms 以内`,
  );
} finally {
  await application.close();
}
