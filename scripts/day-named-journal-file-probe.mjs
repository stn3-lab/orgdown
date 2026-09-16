#!/usr/bin/env node
/**
 * A file named for a day is a bucket, and a file nothing can read is named
 * (`ADR-0186`, `ADR-0188`, `ADR-0002`).
 *
 * The waterfall view used to accept a journal file **only when its name was the
 * first day of the period the workspace is set to**. So a journal somebody wrote
 * while the setting was `daily`, or one written in Emacs at the same time, was
 * not "read differently" — it was not read at all: the file sat in the folder
 * the application manages, and the timeline said there was nothing in it. Text
 * the user wrote is the truth; a setting decides where *new* entries go, and it
 * cannot be the reason a file that exists is invisible (`ADR-0002`).
 *
 * It drives the **packaged** application against a folder built here: one
 * Wednesday file and one Friday file in a workspace whose setting is untouched
 * (so it is `weekly`), plus a hand-written day file in the *wrong* year folder.
 * All three must be on the timeline.
 *
 * The second half is the other side of the same rule (`ADR-0188`): a file in
 * `journal/` that is not named for a day is not a bucket, so the timeline cannot
 * show it — and it must **say** so rather than leave it invisible. The two files
 * that are read by other surfaces (an attachment) or that belong to the system
 * (`.DS_Store`) must not be in that sentence, and the note list must say the
 * same thing about `notes/`.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/day-named-journal-file-probe.mjs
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

const workspace = join(tmpdir(), 'orgdown-day-named-journal');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** One managed entry, as the application writes them. */
const bucketFile = (title, heading, id, stamp) =>
  [
    `#+TITLE: ${title}`,
    '',
    `* ${heading}`,
    `** 09:00 ${id}`,
    '  :PROPERTIES:',
    `  :ID: ${id}`,
    `  :CREATED: ${stamp}`,
    `  :UPDATED: ${stamp}`,
    '  :END:',
    '  写在别处的正文',
    '',
  ].join('\n');

/** What the timeline must show, and what it must leave alone. */
const WEDNESDAY = 'wednesday-phrase';
const FRIDAY = 'friday-phrase';
const MISFILED = 'misfiled-phrase';
const NOT_A_DAY = 'not-a-day-phrase';
/** A file in `notes/` that is not a note, and must be named (`ADR-0188`). */
const NOT_A_NOTE = 'notes/草稿.md';

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'journal/2026'), { recursive: true });
mkdirSync(join(workspace, 'journal/2025'), { recursive: true });

/*
 * Wednesday and Friday of a week whose Monday is 2026-09-14: the layout this
 * workspace would have written is `journal/2026/2026-09-14.org`, and neither of
 * these two is it. The workspace has no `.orgdown/` at all, so its granularity
 * is the default (`weekly`).
 */
writeFileSync(
  join(workspace, 'journal/2026/2026-09-16.org'),
  bucketFile('2026-09-16', '2026-09-16 Wednesday', WEDNESDAY, '2026-09-16T01:00:00.000Z'),
);
writeFileSync(
  join(workspace, 'journal/2026/2026-09-18.org'),
  bucketFile('2026-09-18', '2026-09-18 Friday', FRIDAY, '2026-09-18T01:00:00.000Z'),
);
/* Moved between year folders by hand: still text somebody wrote. */
writeFileSync(
  join(workspace, 'journal/2025/2026-09-16.org'),
  bucketFile('2026-09-16', '2026-09-16 Wednesday', MISFILED, '2026-09-16T02:00:00.000Z'),
);
/* Not a day at all: not a bucket, and not this rule's business. */
writeFileSync(join(workspace, 'journal/2026/scratch.org'), `#+TITLE: scratch\n* ${NOT_A_DAY}\n`);
/* Read by another surface, and not somebody's writing: neither is reported. */
mkdirSync(join(workspace, 'journal/attachments'), { recursive: true });
writeFileSync(join(workspace, 'journal/attachments/voice.m4a'), 'not really audio');
writeFileSync(join(workspace, 'journal/2026/.DS_Store'), 'not a person');
mkdirSync(join(workspace, 'notes'), { recursive: true });
writeFileSync(join(workspace, NOT_A_NOTE), '# 从别处拷来的一份草稿\n');

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-day-named-userdata') },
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

  await page.waitForTimeout(5000);
  const shown = await page.locator('body').innerText();

  for (const [what, phrase] of [
    ['星期三那份（周设置下不会被写出来的名字）', WEDNESDAY],
    ['星期五那份', FRIDAY],
    ['被手工挪到别的年份文件夹的那份', MISFILED],
  ]) {
    if (!shown.includes(phrase)) {
      throw new Error(`${what}没有出现在时间线上：\n${shown.slice(0, 1500)}`);
    }
  }
  if (shown.includes(NOT_A_DAY)) {
    throw new Error('一个不叫日期的文件被当成了桶：它没有任何日子可以归属。');
  }
  const aboutJournal = '日记目录里还有 1 个文件这里读不了：journal/2026/scratch.org';
  if (!shown.includes(aboutJournal)) {
    throw new Error(`时间线没有点名那个读不了的文件：\n${shown.slice(0, 1500)}`);
  }
  for (const quiet of ['voice.m4a', '.DS_Store']) {
    if (shown.includes(quiet)) {
      throw new Error(`把 ${quiet} 也列进了读不了的文件里。`);
    }
  }

  /* The note list says the same thing about its own folder (`ADR-0188`). */
  await page.goto('http://127.0.0.1:4317/notes', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const notes = await page.locator('body').innerText();
  const aboutNotes = `笔记目录里还有 1 个文件这里读不了：${NOT_A_NOTE}`;
  if (!notes.includes(aboutNotes)) {
    throw new Error(`笔记列表没有点名那个读不了的文件：\n${notes.slice(0, 1500)}`);
  }

  console.log('时间线上读到了三份按天命名的日记文件（周三 / 周五 / 挪过文件夹的那份）');
  console.log(`不叫日期的文件没有被当成桶，而是被点名：${aboutJournal}`);
  console.log(`笔记列表同一句话：${aboutNotes}`);
  console.log('附件与 .DS_Store 不在那句话里（一个是别的面读的，一个是系统自己的）');
  console.log(`页面片段：${shown.split('\n').filter((line) => line.includes('phrase')).join(' | ')}`);
} finally {
  await application.close();
}
