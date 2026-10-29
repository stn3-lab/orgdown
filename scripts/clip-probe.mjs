#!/usr/bin/env node
/**
 * Clipping a page into the timeline (`F-CI-002` US-CI-002.3, `ADR-0249`/`ADR-0250`).
 *
 * The two halves of this feature are a route the bridge answers for a **page**
 * (only with the workspace's token) and a settings section that makes the
 * bookmark which carries that token. What neither half proves alone is the loop:
 * *press the bookmark on some page and the entry is in the timeline*.
 *
 * This probe does the whole loop against the **packaged** application: it opens
 * 设置 ▸ 剪藏, presses 生成剪藏书签, reads the bookmarklet out of the screen,
 * fires the request that bookmarklet would fire — with **another page's
 * `Origin`**, because that is the caller the guard exists to refuse — and then
 * looks at the timeline for the entry.
 *
 * It measures four things that would each be invisible otherwise:
 *
 * * the token the section writes is the one the bookmarklet carries;
 * * a page with the wrong token gets a 403 and writes nothing;
 * * a page with the right one writes one entry: the source as a link, the
 *   selection under it, `:SOURCE_URL:` beside them;
 * * the application shows it — the file is the truth, and the screen agrees.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/clip-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passWelcome } from './lib/welcome.mjs';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = mkdtempSync(join(tmpdir(), 'orgdown-clip-probe-'));
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

const PAGE = {
  url: 'https://some-article.example/one',
  title: '剪藏的那一篇文章',
  selection: '这一段是被选中剪下来的。',
};

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-clip-probe-userdata') },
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
  await passWelcome(page);
  const origin = new URL(page.url()).origin;

  await page.getByRole('button', { name: '设置' }).first().click();
  /* Settings shows one section at a time (`ADR-0279`), and clipping lives in 采集. */
  await page
    .getByRole('navigation', { name: '设置分节' })
    .getByRole('button', { name: '采集' })
    .click();
  const section = page.getByRole('region', { name: '剪藏' });
  await section.waitFor({ timeout: 30000 });
  await section.getByRole('button', { name: '生成剪藏书签' }).click();

  const field = section.getByLabel('剪藏书签');
  await field.waitFor({ timeout: 15000 });
  const bookmarklet = await field.inputValue();

  const token = /token:'([0-9a-f]{32})'/u.exec(bookmarklet)?.[1];
  if (token === undefined) {
    throw new Error(`书签里没有令牌：\n${bookmarklet}`);
  }
  if (!bookmarklet.startsWith(`javascript:(()=>{`) || !bookmarklet.includes(`${origin}/clip`)) {
    throw new Error(`书签指向的不是这个应用：\n${bookmarklet}`);
  }
  const onDisk = readFileSync(join(workspace, '.orgdown/clip-token'), 'utf8').trim();
  if (onDisk !== token) {
    throw new Error(`书签里的令牌和工作区里的不是同一个：${token} / ${onDisk}`);
  }

  /** Sends what the bookmarklet sends, with another page's `Origin`. */
  const clip = async (value) =>
    page.request.post(`${origin}/clip`, {
      headers: { Origin: 'https://some-article.example', 'Content-Type': 'text/plain' },
      data: { token: value, url: PAGE.url, title: PAGE.title, text: PAGE.selection },
    });

  const refused = await clip('nope');
  if (refused.status() !== 403) {
    throw new Error(`错令牌居然是 ${String(refused.status())}`);
  }
  if (readBuckets().includes(PAGE.selection)) {
    throw new Error('错令牌也写进去了');
  }

  const accepted = await clip(token);
  if (accepted.status() !== 200) {
    throw new Error(`对令牌却被拒了：${String(accepted.status())} ${await accepted.text()}`);
  }

  const written = readBuckets();
  for (const wanted of [`[[${PAGE.url}][${PAGE.title}]]`, PAGE.selection, `:SOURCE_URL: ${PAGE.url}`]) {
    if (!written.includes(wanted)) {
      throw new Error(`工作区里没有「${wanted}」：\n${written}`);
    }
  }

  /* And the application shows it: the reader's side of the same fact. */
  await page.goto(`${origin}/timeline`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const shown = await page.getByText(PAGE.title, { exact: false }).count();
  if (shown === 0) {
    throw new Error('随记上没有这条剪藏');
  }

  console.log(`设置里生成了一个书签，它带着工作区里的令牌（${token.slice(0, 8)}…）并指向 ${origin}/clip。`);
  console.log(`另一个页面（Origin: https://some-article.example）用错令牌 → ${String(refused.status())}，什么都没写。`);
  console.log(`用对令牌 → ${String(accepted.status())}，工作区里写着：`);
  console.log(
    readdirSync(join(workspace, 'journal'), { recursive: true })
      .map((entry) => join(workspace, 'journal', String(entry)))
      .filter((path) => path.endsWith('.org'))
      .map((path) => readFileSync(path, 'utf8'))
      .join('\n')
      .split('\n')
      .filter((line) => line.includes(PAGE.url) || line.includes(PAGE.selection))
      .map((line) => `  ${line.trim()}`)
      .join('\n'),
  );
  console.log(`随记上看得到它：${PAGE.title}`);

  /** Every `.org` file in the workspace, as one string. */
  function readBuckets() {
    return readdirSync(join(workspace, 'journal'), { recursive: true })
      .map((entry) => join(workspace, 'journal', String(entry)))
      .filter((path) => path.endsWith('.org'))
      .map((path) => readFileSync(path, 'utf8'))
      .join('\n');
  }
} finally {
  await application.close();
}
