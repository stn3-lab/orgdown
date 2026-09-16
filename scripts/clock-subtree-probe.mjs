#!/usr/bin/env node
/**
 * A parent task shows what its whole subtree took (`F-TPM-007`, `ADR-0189`).
 *
 * A child headline is a task of its own (`tasks.ts`), so the number beside a
 * parent's clock control — its **own** minutes — is not the answer to "how long
 * did this workstream take". Org answers that question with a subtree sum, and
 * this application had a name for the gap and no implementation: *"Org's subtree
 * sum is a third number, and a caller that wants it can add the children up
 * itself."*
 *
 * The probe builds a week with a project whose own logbook holds 30 minutes and
 * whose child holds an hour, opens the tasks page of the **packaged**
 * application, and reads the row: it must show both numbers, and the child must
 * show only its own. It then opens the row's panel, where both are written in
 * full.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/clock-subtree-probe.mjs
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

const workspace = join(tmpdir(), 'orgdown-clock-subtree');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** The parent's own half hour and the child's hour: 0:30 / 1:30. */
const PARENT = '调研报告';
const CHILD = '读三篇论文';

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });

/*
 * A project in a note: the natural home for work with sub-tasks, and one where
 * both headings are tasks the list shows.
 */
writeFileSync(
  join(workspace, 'notes/调研.org'),
  [
    '#+TITLE: 调研',
    '',
    `* TODO ${PARENT}`,
    '  :LOGBOOK:',
    '  CLOCK: [2026-09-07 Mon 09:00]--[2026-09-07 Mon 09:30] => 0:30',
    '  :END:',
    `** TODO ${CHILD}`,
    '   :LOGBOOK:',
    '   CLOCK: [2026-09-07 Mon 10:00]--[2026-09-07 Mon 11:00] => 1:00',
    '   :END:',
    '',
  ].join('\n'),
);

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-clock-subtree-data') },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application
        .windows()
        .find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the window never appeared');
  })();

  await page.waitForTimeout(4000);
  await page.goto('http://127.0.0.1:4317/tasks?list=all', { waitUntil: 'domcontentloaded' });
  await page.getByText(PARENT, { exact: true }).waitFor({ timeout: 30000 });

  /** The row a task was found in, as text. */
  const rowText = async (text) => {
    const found = page.getByText(text, { exact: true }).first();
    const row = found.locator('xpath=ancestor::li[1]');
    return (await row.count()) > 0 ? await row.innerText() : await found.innerText();
  };

  const parent = await rowText(PARENT);
  const child = await rowText(CHILD);

  if (!parent.includes('0:30')) {
    throw new Error(`父任务那行没有它自己的时间：\n${parent}`);
  }
  if (!parent.includes('含子任务 1:30')) {
    throw new Error(`父任务那行没有子树合计（CLOCKSUM）：\n${parent}`);
  }
  if (child.includes('含子任务')) {
    throw new Error(`子任务没有子任务，不该说"含子任务"：\n${child}`);
  }
  if (!child.includes('1:00')) {
    throw new Error(`子任务那行没有它自己的时间：\n${child}`);
  }

  /* The panel writes both numbers out in full. */
  await page.getByText(PARENT, { exact: true }).first().click();
  const panel = page.getByRole('complementary', { name: '任务详情' });
  await panel.waitFor({ timeout: 30000 });
  /*
   * The panel reads the day's dates and this task's intervals after it opens —
   * they are asked for rather than carried in the list (`F-TPM-007` AC2.1) — so
   * the panel is on screen before it knows what is in the file. Wait for the
   * reading to land rather than racing it: the row's numbers are already known
   * (the list carries them), and the interval list is not.
   */
  let panelText = await panel.innerText();
  for (let attempt = 0; attempt < 40 && panelText.includes('还没有计时'); attempt += 1) {
    await page.waitForTimeout(250);
    panelText = await panel.innerText();
  }
  if (!panelText.includes('已计 0:30') || !panelText.includes('含子任务共 1:30')) {
    throw new Error(`任务详情里两个数没有写全：\n${panelText}`);
  }
  if (panelText.includes('还没有计时')) {
    throw new Error(`任务详情没有读出那条计时记录：\n${panelText}`);
  }
  /*
   * The interval's own times live in `datetime-local` controls, which are not
   * part of an element's text — read them from the control, not from the page.
   */
  const start = await panel.locator('input[type="datetime-local"]').first().inputValue();
  if (!start.startsWith('2026-09-07')) {
    throw new Error(`任务详情里的计时记录不是那条 09:00 的：${start}`);
  }

  console.log(`父任务那行：${parent.replace(/\s+/gu, ' ')}`);
  console.log(`子任务那行：${child.replace(/\s+/gu, ' ')}`);
  const numbers = panelText
    .split('\n')
    .filter((line) => line.startsWith('已计') || line.startsWith('含子任务共'));
  console.log(`任务详情：${numbers.join(' · ')}；计时记录的第一条开始于 ${start}`);
} finally {
  await application.close();
}
