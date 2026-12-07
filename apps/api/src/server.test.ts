import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequestHandler, type ServerOverrides } from './server.ts';
import type { ApiConfig } from './config.ts';
import type { AgentRunner } from './agents/types.ts';

/** A runner that answers with a fixed string. */
const runnerReturning = (id: string, text: string): AgentRunner => ({
  id,
  run: async () => text,
});

const configWith = (overrides: Partial<ApiConfig> = {}): ApiConfig => ({
  port: 0,
  agents: [{ id: 'codex', label: 'Codex CLI', command: 'codex', args: ['exec', '{prompt}'] }],
  defaultAgent: 'codex',
  defaultWorkingDirectory: null,
  timeoutMs: 1000,
  transcriber: null,
  transcriberTimeoutMs: 30_000,
  webRoot: null,
  ...overrides,
});

/**
 * Builds a request that streams the given body.
 * @param method - HTTP method.
 * @param url - Request path.
 * @param body - Value to serialise, when there is one.
 * @param headers - Request headers, when the case is about them.
 * @returns A request-shaped async iterable.
 */
const request = (
  method: string,
  url: string,
  body?: unknown,
  headers?: Readonly<Record<string, string>>,
): IncomingMessage => {
  const payload = body === undefined ? '' : JSON.stringify(body);
  return Object.assign(Readable.from(payload === '' ? [] : [Buffer.from(payload)]), {
    method,
    url,
    ...(headers === undefined ? {} : { headers }),
  }) as unknown as IncomingMessage;
};

/** Captures what a handler writes. */
const responseCapture = () => {
  const captured = { status: 0, body: '', headers: {} as Record<string, unknown> };
  const response = {
    setHeader: (name: string, value: unknown) => {
      captured.headers[name.toLowerCase()] = value;
      return response;
    },
    writeHead: (status: number, headers?: Record<string, unknown>) => {
      captured.status = status;
      captured.headers = { ...captured.headers, ...(headers ?? {}) };
      return response;
    },
    end: (payload?: string) => {
      captured.body = payload ?? '';
      return response;
    },
  } as unknown as ServerResponse;
  return {
    captured,
    response,
    json: () => JSON.parse(captured.body) as Record<string, unknown>,
  };
};

/**
 * Runs one request through the handler.
 * @param config - Server configuration.
 * @param overrides - Test seam for runners and PATH.
 * @param method - HTTP method.
 * @param url - Request path.
 * @param body - Request body, when there is one.
 * @param headers - Request headers, when the case is about them.
 * @returns The captured response.
 */
const call = async (
  config: ApiConfig,
  overrides: ServerOverrides,
  method: string,
  url: string,
  body?: unknown,
  headers?: Readonly<Record<string, string>>,
) => {
  const capture = responseCapture();
  await createRequestHandler(config, overrides)(
    request(method, url, body, headers),
    capture.response,
  );
  return capture;
};

const noAgents: ServerOverrides = { runners: new Map() };

/**
 * A request that arrived over a socket, so the handler can see where from.
 *
 * The other helper builds a request with no socket at all — that is a caller
 * inside this process, which is not the network. This one is what a phone or a
 * laptop on the same wifi looks like.
 *
 * @param peer - `remoteAddress` the socket would report.
 * @param method - HTTP method.
 * @param url - Request path.
 * @param headers - Request headers, when the case is about them.
 * @returns A request-shaped async iterable with a socket.
 */
const requestFrom = (
  peer: string,
  method: string,
  url: string,
  headers?: Readonly<Record<string, string>>,
): IncomingMessage =>
  Object.assign(request(method, url, undefined, headers) as object, {
    socket: { remoteAddress: peer },
  }) as unknown as IncomingMessage;

test('health answers without describing configuration', async () => {
  const result = await call(configWith(), noAgents, 'GET', '/health');

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), { status: 'ok' });
});

test('refuses a request from a page on the web, without starting anything', async () => {
  let ran = false;
  const overrides: ServerOverrides = {
    runners: new Map([
      [
        'codex',
        {
          id: 'codex',
          run: async () => {
            ran = true;
            return 'the agent did the thing';
          },
        },
      ],
    ]),
  };

  /*
   * `text/plain` is what makes this the dangerous shape: a browser sends it
   * cross-origin without a preflight, so nothing but the bridge itself can
   * stand between the page and the user's agent (`ADR-0023`).
   */
  const result = await call(
    configWith(),
    overrides,
    'POST',
    '/agents/run',
    { prompt: 'delete my notes' },
    { host: '127.0.0.1:3000', origin: 'https://evil.example', 'content-type': 'text/plain' },
  );

  assert.equal(result.captured.status, 403);
  assert.equal(ran, false);
});

test('answers a page only where the workspace’s own clip token says so', async (t) => {
  /*
   * `ADR-0249`: a bookmarklet runs in somebody else's page, so its request is
   * exactly the shape the guard exists to refuse — and it is answered anyway,
   * because the workspace handed that page a token. What this measures is the
   * whole door: the same foreign `Origin`, twice, differing only in the token.
   */
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-clip-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });
  writeFileSync(join(workspace, '.orgdown/clip-token'), `${'f'.repeat(32)}\n`);

  const config = configWith({ defaultWorkingDirectory: workspace });
  const page = { host: '127.0.0.1:3000', origin: 'https://some-article.example', 'content-type': 'text/plain' };

  const refused = await call(
    config,
    noAgents,
    'POST',
    '/clip',
    { token: 'wrong', url: 'https://some-article.example/a' },
    page,
  );
  assert.equal(refused.captured.status, 403);

  const accepted = await call(
    config,
    noAgents,
    'POST',
    '/clip',
    {
      token: 'f'.repeat(32),
      url: 'https://some-article.example/a',
      title: '一篇文章',
      text: '选中了这一段',
    },
    page,
  );
  assert.equal(accepted.captured.status, 200);
  /*
   * The answer is readable by the page, which is what lets a bookmarklet say
   * "已经剪好了" instead of going quiet: `mode: 'cors'` needs this header and
   * nothing else here is open — the token is what decides who gets an answer.
   */
  assert.equal(accepted.captured.headers['access-control-allow-origin'], '*');

  /*
   * And the clip really is text in the workspace: one bucket, holding the source
   * as a link and the selection under it. Nothing about this route is a promise
   * that ends at a 200.
   */
  const written = readdirSync(join(workspace, 'journal'), { recursive: true })
    .map((entry) => join(workspace, 'journal', String(entry)))
    .filter((path) => path.endsWith('.org'))
    .map((path) => readFileSync(path, 'utf8'))
    .join('\n');
  assert.match(written, /\[\[https:\/\/some-article\.example\/a\]\[一篇文章\]\]/u);
  assert.match(written, /选中了这一段/u);
  assert.match(written, /:SOURCE_URL: https:\/\/some-article\.example\/a/u);
});

test('refuses a request that arrived over the network, however it is addressed', async () => {
  let ran = false;
  const overrides: ServerOverrides = {
    runners: new Map([
      [
        'codex',
        {
          id: 'codex',
          run: async () => {
            ran = true;
            return 'the agent did the thing';
          },
        },
      ],
    ]),
  };

  /*
   * A workspace may open its calendar to the network (`ADR-0037` §4), and the
   * socket then binds every interface — so the only thing standing between the
   * network and the user's agent is this check. Measured before the peer rule,
   * with the switch on: this exact request answered **200 and ran the agent**,
   * because `Host` is a header the caller writes and a raw client sends none.
   */
  const capture = responseCapture();
  await createRequestHandler(configWith(), overrides)(
    requestFrom('192.168.31.160', 'POST', '/agents/run', {
      host: '127.0.0.1:3000',
      'content-type': 'application/json',
    }),
    capture.response,
  );

  assert.equal(capture.captured.status, 403);
  assert.equal(ran, false);
  assert.match(String(capture.json().error), /only answers this machine/u);
});

test('refuses a request addressed to another name', async () => {
  // DNS rebinding: the page and the bridge look like one origin to the browser,
  // and the answer would be readable — so the listing must not be served either.
  const result = await call(
    configWith(),
    noAgents,
    'GET',
    '/agents',
    undefined,
    { host: 'evil.example', origin: 'http://evil.example' },
  );

  assert.equal(result.captured.status, 403);
  assert.equal(result.json().agents, undefined);
});

test('answers the window it is part of', async () => {
  const overrides: ServerOverrides = {
    runners: new Map([['codex', runnerReturning('codex', 'generated')]]),
  };

  const result = await call(
    configWith(),
    overrides,
    'POST',
    '/agents/run',
    { prompt: 'write' },
    { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' },
  );

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), { text: 'generated', agent: 'codex' });
});

test('lists configured agents with their availability', async () => {
  const result = await call(configWith(), { pathValue: '/nonexistent' }, 'GET', '/agents');

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), {
    agents: [{ id: 'codex', label: 'Codex CLI', available: false }],
    defaultAgent: 'codex',
  });
});

test('runs the default agent', async () => {
  const overrides: ServerOverrides = {
    runners: new Map([['codex', runnerReturning('codex', 'generated')]]),
  };

  const result = await call(configWith(), overrides, 'POST', '/agents/run', { prompt: 'write' });

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), { text: 'generated', agent: 'codex' });
});

test('runs a named agent', async () => {
  const overrides: ServerOverrides = {
    runners: new Map([
      ['codex', runnerReturning('codex', 'from codex')],
      ['claude', runnerReturning('claude', 'from claude')],
    ]),
  };

  const result = await call(configWith(), overrides, 'POST', '/agents/run', {
    agent: 'claude',
    prompt: 'write',
  });

  assert.deepEqual(result.json(), { text: 'from claude', agent: 'claude' });
});

test('starts a run in the configured workspace when the request names none', async () => {
  const seen: (string | undefined)[] = [];
  const overrides: ServerOverrides = {
    runners: new Map([
      [
        'codex',
        {
          id: 'codex',
          run: async (agentRequest) => {
            seen.push(agentRequest.workingDirectory);
            return 'generated';
          },
        },
      ],
    ]),
  };

  const config = configWith({ defaultWorkingDirectory: '/home/user/notes' });
  await call(config, overrides, 'POST', '/agents/run', { prompt: 'write' });
  await call(config, overrides, 'POST', '/agents/run', {
    prompt: 'write',
    workingDirectory: '/tmp/elsewhere',
  });

  // The configured workspace is the default; an explicit request still wins.
  assert.deepEqual(seen, ['/home/user/notes', '/tmp/elsewhere']);
});

test('explains that no agent is configured', async () => {
  const result = await call(configWith(), noAgents, 'POST', '/agents/run', { prompt: 'write' });

  assert.equal(result.captured.status, 503);
  assert.match(String(result.json().error), /No local agent configured/);
  assert.deepEqual(result.json().configured, []);
});

test('rejects a body without a prompt', async () => {
  const result = await call(configWith(), noAgents, 'POST', '/agents/run', { prompt: '  ' });

  assert.equal(result.captured.status, 400);
});

test('rejects a body that is not JSON', async () => {
  const capture = responseCapture();
  const raw = Object.assign(Readable.from([Buffer.from('not json')]), {
    method: 'POST',
    url: '/agents/run',
  }) as unknown as IncomingMessage;

  await createRequestHandler(configWith(), noAgents)(raw, capture.response);

  assert.equal(capture.captured.status, 400);
});

test('turns an agent failure into a response rather than a crash', async () => {
  const overrides: ServerOverrides = {
    runners: new Map([
      [
        'codex',
        {
          id: 'codex',
          run: async () => {
            throw new Error('boom');
          },
        },
      ],
    ]),
  };

  const result = await call(configWith(), overrides, 'POST', '/agents/run', { prompt: 'x' });

  assert.equal(result.captured.status, 500);
  assert.deepEqual(result.json(), { error: 'The agent failed unexpectedly.' });
});

test('answers 404 for anything else', async () => {
  const result = await call(configWith(), noAgents, 'GET', '/admin');

  assert.equal(result.captured.status, 404);
});

test('writes a capture into the configured workspace', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-server-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));

  const result = await call(
    configWith({ defaultWorkingDirectory: workspace }),
    noAgents,
    'POST',
    '/capture',
    { text: '没有窗口时的捕获', capturedApp: 'com.apple.Safari' },
  );

  assert.equal(result.captured.status, 200);
  const body = result.json() as { readonly bucket: string; readonly id: string };
  const text = readFileSync(join(workspace, body.bucket), 'utf8');
  assert.match(text, /没有窗口时的捕获/);
  assert.match(text, /:CAPTURED_APP: com\.apple\.Safari/);
  assert.match(text, new RegExp(`:ID: ${body.id}`));
});

test('refuses a capture when no workspace has been chosen', async () => {
  const result = await call(configWith(), noAgents, 'POST', '/capture', { text: '收到哪儿？' });

  assert.equal(result.captured.status, 409);
  assert.match(JSON.stringify(result.json()), /ORGDOWN_WORKSPACE/);
});

test('refuses a capture body that is not JSON', async () => {
  const result = await call(
    configWith({ defaultWorkingDirectory: '/notes' }),
    noAgents,
    'POST',
    '/capture',
    undefined,
  );

  assert.equal(result.captured.status, 400);
});

/** Writes a stand-in transcriber that prints a fixed line. */
const fakeTranscriber = (line: string): string => {
  const file = join(mkdtempSync(join(tmpdir(), 'orgdown-server-transcriber-')), 'fake');
  writeFileSync(file, `#!/bin/sh\necho "${line}"\n`);
  chmodSync(file, 0o755);
  return file;
};

/** A workspace holding one attachment. */
const workspaceWithAttachment = (t: { after: (fn: () => void) => void }): string => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-server-voice-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  mkdirSync(join(workspace, 'journal', 'attachments'), { recursive: true });
  // The workspace configuration lives here, and a test that sets a transcriber
  // in it is exactly the shape the packaged application runs in (`ADR-0164`).
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });
  writeFileSync(join(workspace, 'journal', 'attachments', 'voice.webm'), 'bytes');
  return workspace;
};

test('transcribes an attachment through the program the user configured', async (t) => {
  const workspace = workspaceWithAttachment(t);
  const command = fakeTranscriber('今天和团队讨论了排期。');

  const result = await call(
    configWith({
      defaultWorkingDirectory: workspace,
      transcriber: { command, args: ['{file}'] },
    }),
    noAgents,
    'POST',
    '/transcribe',
    { path: 'journal/attachments/voice.webm' },
  );

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), { text: '今天和团队讨论了排期。' });
});

test('says transcription is unavailable when no program is configured', async (t) => {
  const workspace = workspaceWithAttachment(t);

  const result = await call(
    configWith({ defaultWorkingDirectory: workspace }),
    noAgents,
    'POST',
    '/transcribe',
    { path: 'journal/attachments/voice.webm' },
  );

  assert.equal(result.captured.status, 503);
  // The sentence names the place a user of the packaged application can act on,
  // not only the environment variable a headless bridge is told with
  // (`ADR-0164`).
  assert.match(JSON.stringify(result.json()), /设置/);
});

test('transcribes through the program the workspace chose, with no environment at all', async (t) => {
  /*
   * The gap `ADR-0164` closes: the desktop application is launched by clicking
   * an icon, so `ORGDOWN_TRANSCRIBER_COMMAND` is not something a user can set.
   * The workspace's own setting is read per request, and this is the shape the
   * packaged application runs in — no environment, one file.
   */
  const workspace = workspaceWithAttachment(t);
  const command = fakeTranscriber('从工作区设置里读到的程序。');
  writeFileSync(
    join(workspace, '.orgdown', 'config.json'),
    JSON.stringify({ version: 1, transcriber: { command, args: '{file}' } }),
  );

  const result = await call(
    configWith({ defaultWorkingDirectory: workspace }),
    noAgents,
    'POST',
    '/transcribe',
    { path: 'journal/attachments/voice.webm' },
  );

  assert.equal(result.captured.status, 200);
  assert.deepEqual(result.json(), { text: '从工作区设置里读到的程序。' });
});

test('a transcriber chosen in the application is used on the next call, without a restart', async (t) => {
  /*
   * The program is resolved per request rather than at startup, so choosing one
   * in the settings dialog takes effect on the next recording — the alternative
   * is a dialog that quietly does nothing until the application is relaunched.
   */
  const workspace = workspaceWithAttachment(t);
  const config = configWith({ defaultWorkingDirectory: workspace });
  const first = fakeTranscriber('第一个程序。');
  const second = fakeTranscriber('第二个程序。');

  writeFileSync(
    join(workspace, '.orgdown', 'config.json'),
    JSON.stringify({ version: 1, transcriber: { command: first, args: '{file}' } }),
  );
  const before = await call(config, noAgents, 'POST', '/transcribe', {
    path: 'journal/attachments/voice.webm',
  });
  assert.deepEqual(before.json(), { text: '第一个程序。' });

  writeFileSync(
    join(workspace, '.orgdown', 'config.json'),
    JSON.stringify({ version: 1, transcriber: { command: second, args: '{file}' } }),
  );
  const after = await call(config, noAgents, 'POST', '/transcribe', {
    path: 'journal/attachments/voice.webm',
  });
  assert.deepEqual(after.json(), { text: '第二个程序。' });
});

test('the workspace beats an environment transcriber, in the running server', async (t) => {
  /*
   * Precedence, at the route rather than in the resolver's own test: two places
   * can hold this answer, and a workspace that names a program has said what it
   * wants.
   */
  const workspace = workspaceWithAttachment(t);
  const fromSettings = fakeTranscriber('设置里的那个。');
  const fromEnvironment = fakeTranscriber('环境变量里的那个。');
  writeFileSync(
    join(workspace, '.orgdown', 'config.json'),
    JSON.stringify({ version: 1, transcriber: { command: fromSettings, args: '{file}' } }),
  );

  const result = await call(
    configWith({
      defaultWorkingDirectory: workspace,
      transcriber: { command: fromEnvironment, args: ['{file}'] },
    }),
    noAgents,
    'POST',
    '/transcribe',
    { path: 'journal/attachments/voice.webm' },
  );

  assert.deepEqual(result.json(), { text: '设置里的那个。' });
});

test('does not transcribe a file that is not there', async (t) => {
  const workspace = workspaceWithAttachment(t);
  const command = fakeTranscriber('never reached');

  const result = await call(
    configWith({
      defaultWorkingDirectory: workspace,
      transcriber: { command, args: ['{file}'] },
    }),
    noAgents,
    'POST',
    '/transcribe',
    { path: 'journal/attachments/gone.webm' },
  );

  assert.equal(result.captured.status, 404);
});

test('refuses to transcribe anything that is not an attachment', async (t) => {
  const workspace = workspaceWithAttachment(t);
  const command = fakeTranscriber('never reached');
  const config = configWith({
    defaultWorkingDirectory: workspace,
    transcriber: { command, args: ['{file}'] },
  });

  const result = await call(config, noAgents, 'POST', '/transcribe', {
    path: 'journal/2026/2026-09-14.org',
  });

  assert.equal(result.captured.status, 400);
});

test('reads one page’s title for a link card, and refuses anything else', async () => {
  /*
   * The second route that reaches the network (`ADR-0217`), and the test answers
   * in `fetch`'s place for the same reason the feed's does. What it reads is one
   * `<title>`; what it refuses is every address that is not a page on the web.
   */
  const answer = async () => ({
    ok: true,
    status: 200,
    text: async () => '<html><head><title>间隔重复</title></head></html>',
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html' : null) },
  });
  const read = await call(
    configWith(),
    { ...noAgents, fetchImpl: answer },
    'POST',
    '/links/title',
    { url: 'https://example.com/a' },
  );

  assert.equal(read.captured.status, 200);
  assert.equal(read.json().title, '间隔重复');
  assert.equal(read.json().host, 'example.com');

  const refused = await call(configWith(), noAgents, 'POST', '/links/title', {
    url: 'file:///etc/passwd',
  });

  assert.equal(refused.captured.status, 400);
});
