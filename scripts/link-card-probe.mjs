#!/usr/bin/env node
/**
 * A link card is fetched only when the reader asks for it (`F-OE-006` AC3,
 * `ADR-0217`).
 *
 * This is the one part of `F-OE-006` that leaves the machine, and the whole
 * record is about *when* it does. Four rules, and each one is a measurement here
 * rather than a claim:
 *
 * 1. **nothing goes out on render** — a note full of addresses must not tell
 *    every site in it that the note was opened (`ADR-0036`; the same zero
 *    `ADR-0095`'s video card counts);
 * 2. **the press fetches once**, and the answer is drawn as a title beside the
 *    link, while the note itself keeps the address the author wrote
 *    (`ADR-0002`);
 * 3. **the second look costs nothing** — what was read is remembered beside the
 *    workspace (`.orgdown/link-cards.json`) and read *before* the bridge;
 * 4. **the workspace's network switch does not decide this** — that one answers
 *    "may the machine beside me read what this workspace publishes" (inbound,
 *    `ADR-0037` §4), and the record corrected itself on exactly this point: what
 *    consents to a page being fetched is the person pressing the affordance.
 *
 * The pages are a server this probe starts, so every request is counted where it
 * lands; the application is the **packaged** one, so what is measured is what
 * ships.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/link-card-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-link-cards');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const origin = 'http://127.0.0.1:4317';

/** What each page calls itself; `/no-title` deliberately calls itself nothing. */
const TITLES = {
  '/with-title': '本地测试页',
  '/after-switch': '开关之外的一页',
};

/** Where each address was asked for, and how often. */
const hits = new Map();

/** One page, with or without a title. */
const pageOf = (title) =>
  `<!doctype html><html lang="zh"><head>${
    title === null ? '' : `<title>${title}</title>`
  }</head><body>一个用来数请求的页面。</body></html>`;

const pages = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
  hits.set(path, (hits.get(path) ?? 0) + 1);
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(pageOf(path in TITLES ? TITLES[path] : null));
});
await new Promise((resolve) => pages.listen(0, '127.0.0.1', resolve));
const pagesPort = pages.address().port;

/** The address of one page, as the application will see it. */
const address = (path) => `http://127.0.0.1:${pagesPort}${path}`;

/** How many times an address was asked for, so far. */
const asked = (path) => hits.get(path) ?? 0;

/** Two digits, for a day name. */
const pad = (value) => String(value).padStart(2, '0');

const now = new Date();
const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const bucket = join(workspace, 'journal', String(now.getFullYear()), `${day}.org`);

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'journal', String(now.getFullYear())), { recursive: true });

/*
 * One entry, written the way the application writes them (a day heading, an
 * entry heading with its own id, then the body): three links, one of which has
 * no title to find.
 */
writeFileSync(
  bucket,
  [
    `#+TITLE: ${day}`,
    '',
    `* ${day}`,
    `** 09:00 link-cards`,
    '  :PROPERTIES:',
    '  :ID: link-cards',
    `  :CREATED: ${day}T01:00:00.000Z`,
    `  :UPDATED: ${day}T01:00:00.000Z`,
    '  :END:',
    `  看 [[${address('/with-title')}][这篇报道]] 说了什么`,
    `  这个还没有标题：${address('/no-title')}`,
    `  开关关掉之后按这个：[[${address('/after-switch')}][开关之外]]`,
    '',
  ].join('\n'),
);

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-link-cards-data') },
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

  /**
   * The affordance on one link, by the name it gives itself.
   *
   * `exact` because the entry card around this text is itself a `role="button"`
   * that contains the whole line: without it, the card's own name matches too,
   * and a press would land on the card instead of on the affordance.
   */
  const affordance = (label) =>
    page.getByRole('button', { name: `取标题：${label}`, exact: true });

  await page.waitForTimeout(5000);
  await affordance('这篇报道').waitFor({ timeout: 30000 });

  /*
   * 1. Rendering the note asked nobody anything. This is the measurement the
   * whole feature is shaped around: before the press the count is zero, and if
   * the card were fetched on render it would be three.
   */
  const onRender = { withTitle: asked('/with-title'), noTitle: asked('/no-title') };
  if (onRender.withTitle !== 0 || onRender.noTitle !== 0) {
    throw new Error(`渲染时就发请求了：${JSON.stringify(onRender)}`);
  }
  const drawn = await page.locator('body').innerText();
  if (drawn.includes('本地测试页')) {
    throw new Error(`还没按，标题已经画出来了：\n${drawn.slice(0, 800)}`);
  }

  /* 2. The press is the request, and the answer is a title beside the link. */
  await affordance('这篇报道').click();
  await page.getByText('本地测试页').waitFor({ timeout: 20000 });
  if (asked('/with-title') !== 1) {
    throw new Error(`按一次之后那个地址被取了 ${asked('/with-title')} 次，应该正好一次。`);
  }

  /* 3. The note is untouched, and the card lives beside the workspace. */
  const written = readFileSync(bucket, 'utf8');
  if (written.includes('本地测试页')) {
    throw new Error('取回的标题被写进了笔记（ADR-0002：作者写的地址才是那份文件的内容）。');
  }
  if (!written.includes(address('/with-title'))) {
    throw new Error('笔记里原来的地址不见了。');
  }
  const memory = JSON.parse(readFileSync(join(workspace, '.orgdown/link-cards.json'), 'utf8'));
  if (memory.entries?.[address('/with-title')]?.title !== '本地测试页') {
    throw new Error(`工作区旁边没有记住这张卡：${JSON.stringify(memory).slice(0, 400)}`);
  }

  /* 4. A second look reads the memory, not the network. */
  await page.goto(`${origin}/timeline`, { waitUntil: 'domcontentloaded' });
  await affordance('这篇报道').waitFor({ timeout: 30000 });
  await affordance('这篇报道').click();
  await page.getByText('本地测试页').waitFor({ timeout: 20000 });
  if (asked('/with-title') !== 1) {
    throw new Error(
      `刷新之后再按一次，那个地址一共被取了 ${asked('/with-title')} 次——记着的那张卡没有被先读。`,
    );
  }

  /* 5. A page with no title produces a sentence, not a card. */
  await affordance(address('/no-title')).click();
  await page.getByText('那个页面没有标题。').waitFor({ timeout: 20000 });

  /* 6. The LAN switch answers a different question (`ADR-0217` §2's correction). */
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });
  writeFileSync(
    join(workspace, '.orgdown/network.json'),
    `${JSON.stringify({ version: 1, lan: false }, null, 2)}\n`,
  );
  await affordance('开关之外').click();
  await page.getByText('开关之外的一页').waitFor({ timeout: 20000 });

  console.log(`渲染整条笔记之后，服务器上的请求数：${JSON.stringify(onRender)}`);
  console.log(`按下「取标题：这篇报道」之后：/with-title 被取了 ${asked('/with-title')} 次，画出来的是「本地测试页」`);
  console.log(`笔记文件仍然是作者写的那几行；标题记在 .orgdown/link-cards.json 里`);
  console.log(`刷新后再按一次：仍然是 ${asked('/with-title')} 次——先读的是记住的那张卡`);
  console.log(`没有标题的那一页画出的是「那个页面没有标题。」`);
  console.log(`局域网的开关关掉之后，第三个地址照旧被取回来了（那个开关答的是入站的问题）`);
} finally {
  await application.close();
  await new Promise((resolve) => pages.close(resolve));
}
