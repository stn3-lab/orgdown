#!/usr/bin/env node
/**
 * A capture with no window at all (`F-CI-004` stage C3, `ADR-0012`).
 *
 * Two doors lead into the same writer, and neither needs the interface to be
 * open: `orgdown capture` for a terminal or a script, and `POST /capture` for
 * anything that can make a request. The application writes through the same core
 * functions, so the promise is stronger than "it works" — what lands from here
 * is indistinguishable from what lands from there (`ADR-0002`).
 *
 * That promise had never been measured end to end. This probe walks it:
 *
 * * text on the command line, and text from standard input;
 * * the context flags (`--from`, `--url`, `--app`, `--window`) arriving as the
 *   properties the interface writes, in the same drawer;
 * * `--json`, because a script reads the answer;
 * * the two ways a capture can be refused — no workspace named, and nothing to
 *   write — with their exit codes and their sentences;
 * * `POST /capture` against a real bridge process on a real port, including the
 *   refusal when no workspace has been named.
 *
 * Every case reads the **file** afterwards: the entry is the answer, and a
 * screen that agreed with itself would prove nothing.
 *
 * ```bash
 * node scripts/capture-cli-probe.mjs
 * ```
 */

import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const cli = join(repo, 'apps/api/src/cli/main.ts');
const bridge = join(repo, 'apps/api/src/server.ts');
const demo = join(repo, 'packages/orgdown-fixtures/workspaces/demo');

const workspace = mkdtempSync(join(tmpdir(), 'orgdown-capture-cli-'));
cpSync(demo, workspace, { recursive: true });

/** Runs the command line and waits for it to finish. */
const runCli = (args, { stdin = '' } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      env: { ...process.env, ORGDOWN_WORKSPACE: '' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += String(chunk)));
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(stdin);
  });

/**
 * The newest journal bucket, which is where a capture lands.
 * @returns The path and the text of the newest `.org` file under `journal/`.
 */
const newestBucket = () => {
  const files = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (name.endsWith('.org')) {
        files.push(path);
      }
    }
  };
  walk(join(workspace, 'journal'));
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return { path: files[0], text: readFileSync(files[0], 'utf8') };
};

const failures = [];

/**
 * Records one expectation, and prints it either way.
 * @param what - The sentence a reader would say about it.
 * @param ok - Whether it held.
 * @param detail - What was measured, when it did not.
 */
const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

console.log('命令行：');

{
  const first = await runCli(['capture', '命令行里的一句话', '--workspace', workspace]);
  check('退出码 0', first.code === 0, `code=${first.code} ${first.stderr.trim()}`);
  check('说清记进了哪个桶', /已记入 journal\/\d{4}\/\d{4}-\d{2}-\d{2}\.org/u.test(first.stdout), first.stdout.trim());

  const bucket = newestBucket();
  check('文件里有那句话', bucket.text.includes('命令行里的一句话'));
  check('条目带着自己的 ID', /\n\s*:ID: [\w-]+/u.test(bucket.text));
  /*
   * The moment is written twice, and both are the format: the entry's heading
   * carries the local clock a reader scans for, and the drawer carries the
   * machine's own stamp. A file with only one of them is a file either Emacs or
   * the application would misread (`ADR-0007`).
   */
  check('条目带着写入的时刻（表头的钟点）', /^\*\* \d{2}:\d{2} 命令行里的一句话$/mu.test(bucket.text));
  check(
    '条目带着写入的时刻（抽屉里的时间戳）',
    /\n\s*:CREATED: 20\d\d-\d\d-\d\dT[\d:.]+Z/u.test(bucket.text),
  );
}

{
  const piped = await runCli(['capture', '--stdin', '--workspace', workspace], {
    stdin: '从标准输入来的一段话',
  });
  check('标准输入也能记（--stdin）', piped.code === 0 && newestBucket().text.includes('从标准输入来的一段话'), piped.stderr.trim());
}

{
  const context = await runCli([
    'capture',
    '带着上下文的那句话',
    '--workspace',
    workspace,
    '--from',
    'orgdown://journal/demo-2026-09-14-a',
    '--url',
    'https://example.com/an-article',
    '--app',
    'com.example.Reader',
    '--window',
    '一篇文章的标题',
    '--json',
  ]);
  let parsed = null;
  try {
    parsed = JSON.parse(context.stdout);
  } catch {
    parsed = null;
  }
  check('--json 给脚本一个能读的答案', parsed !== null && typeof parsed.id === 'string', context.stdout.trim());
  check('答案里是那个桶', parsed !== null && /^journal\/\d{4}\//u.test(parsed.bucket ?? ''), context.stdout.trim());

  const written = newestBucket().text;
  check('来源写成了属性', written.includes(':CAPTURED_FROM: orgdown://journal/demo-2026-09-14-a'));
  check('网址写成了属性', written.includes(':SOURCE_URL: https://example.com/an-article'));
  check('前台应用写成了属性', written.includes(':CAPTURED_APP: com.example.Reader'));
  check('前台窗口写成了属性', written.includes(':CAPTURED_WINDOW: 一篇文章的标题'));
}

{
  const nowhere = await runCli(['capture', '没有工作区']);
  check('没指明工作区时退出码是 2', nowhere.code === 2, `code=${nowhere.code}`);
  check('并且说清怎么指', nowhere.stderr.includes('ORGDOWN_WORKSPACE'), nowhere.stderr.trim());
}

{
  const empty = await runCli(['capture', '   ', '--workspace', workspace]);
  check('没有内容时退出码是 2', empty.code === 2, `code=${empty.code}`);
  check('并且说清写点什么', empty.stderr.includes('没有内容可记'), empty.stderr.trim());
}

console.log('POST /capture：');

{
  const port = 4123;
  const server = spawn(process.execPath, [bridge], {
    env: { ...process.env, PORT: String(port), ORGDOWN_WORKSPACE: workspace },
  });
  const listening = await new Promise((resolve) => {
    let log = '';
    const timer = setTimeout(() => resolve(false), 15000);
    server.stdout.on('data', (chunk) => {
      log += String(chunk);
      if (log.includes('listening')) {
        clearTimeout(timer);
        resolve(true);
      }
    });
    server.stderr.on('data', () => undefined);
    server.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

  try {
    check('桥接起来了', listening);

    const answered = await fetch(`http://127.0.0.1:${port}/capture`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: '从 HTTP 来的一句话', sourceUrl: 'https://example.com/http' }),
    });
    const body = await answered.json();
    check('POST /capture 收了它', answered.status === 200 && typeof body.id === 'string', JSON.stringify(body));
    const written = newestBucket().text;
    check('那句话进了文件', written.includes('从 HTTP 来的一句话'));
    check('网址也进了抽屉', written.includes(':SOURCE_URL: https://example.com/http'));

    const refused = await fetch(`http://127.0.0.1:${port}/capture`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // A body that is not an object is a caller's mistake, and the answer has
      // to say so rather than writing half an entry.
      body: JSON.stringify('只是文字'),
    });
    check('不是对象的请求体被拒（400）', refused.status === 400, `status=${refused.status}`);
  } finally {
    server.kill();
  }
}

{
  const port = 4124;
  const server = spawn(process.execPath, [bridge], {
    env: { ...process.env, PORT: String(port) },
  });
  const listening = await new Promise((resolve) => {
    let log = '';
    const timer = setTimeout(() => resolve(false), 15000);
    server.stdout.on('data', (chunk) => {
      log += String(chunk);
      if (log.includes('listening')) {
        clearTimeout(timer);
        resolve(true);
      }
    });
    server.stderr.on('data', () => undefined);
    server.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

  try {
    check('没有工作区的桥也起得来', listening);
    const answered = await fetch(`http://127.0.0.1:${port}/capture`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: '没有工作区' }),
    });
    const body = await answered.json();
    check(
      '没有工作区时被拒，并说清为什么（和命令行同一句话）',
      answered.status >= 400 && JSON.stringify(body).includes('工作区') && JSON.stringify(body).includes('ORGDOWN_WORKSPACE'),
      `${answered.status} ${JSON.stringify(body)}`,
    );
  } finally {
    server.kill();
  }
}

if (failures.length > 0) {
  throw new Error(`无窗口的采集有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('命令行与 POST /capture 走的是同一个写入器：文件里见到的是同一个形状。');
