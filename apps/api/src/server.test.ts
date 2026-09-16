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
  calendarToken: null,
  calendarLan: null,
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

test('reads a subscribed calendar through the route, and writes nothing', async () => {
  const feed = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:standup@example.com',
    'SUMMARY:每日站会',
    'DTSTART:20260914T093000',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const result = await call(
    configWith(),
    {
      ...noAgents,
      // The connector is the one place this service reaches the network, so the
      // test answers in its place rather than going out.
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => feed,
        headers: { get: () => null },
      }),
    },
    'POST',
    '/calendar/feed',
    { url: 'https://example.com/work.ics', from: '2026-09-01', to: '2026-10-01' },
  );

  assert.equal(result.captured.status, 200);
  const events = (result.json().events ?? []) as readonly { summary: string }[];
  assert.equal(events[0]?.summary, '每日站会');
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

test('refuses a calendar feed address that is not http(s)', async () => {
  const result = await call(configWith(), noAgents, 'POST', '/calendar/feed', {
    url: 'file:///etc/passwd',
    from: '2026-09-01',
    to: '2026-10-01',
  });

  assert.equal(result.captured.status, 400);
});

test('publishes nothing until the address is turned on', async () => {
  // Off is the state a feed starts in: an address is readable by anyone who has
  // it, so handing one out is the user's decision (`ADR-0037` §4).
  const result = await call(configWith(), noAgents, 'GET', '/calendar/k7Qp2/event.ics');

  assert.equal(result.captured.status, 404);
  assert.match(String(result.json().error), /ORGDOWN_CALENDAR_TOKEN/);
});

test('hands out the addresses a subscriber can be given', async () => {
  const result = await call(
    configWith({ calendarToken: 'k7Qp2' }),
    noAgents,
    'GET',
    '/calendar/feeds',
    undefined,
    { host: '127.0.0.1:3000' },
  );

  assert.equal(result.captured.status, 200);
  const body = result.json() as {
    enabled: boolean;
    feeds: readonly { source: string; name: string; url: string }[];
  };
  assert.equal(body.enabled, true);
  assert.equal(body.feeds.length, 4);
  assert.equal(body.feeds[0]?.source, 'planned');
  assert.equal(body.feeds[0]?.url, 'http://127.0.0.1:3000/calendar/k7Qp2/planned.ics');
});

test('serves a feed as a calendar, with a validator a subscriber can send back', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-published-'));
  try {
    mkdirSync(join(workspace, 'notes'), { recursive: true });
    writeFileSync(
      join(workspace, 'notes', '周报.org'),
      ['#+TITLE: 周报', '', '* 会议记录', '  <2026-09-14 Mon 11:00-12:00> standup', ''].join('\n'),
      'utf8',
    );
    const config = configWith({ calendarToken: 'k7Qp2', defaultWorkingDirectory: workspace });

    const first = await call(config, noAgents, 'GET', '/calendar/k7Qp2/event.ics');
    assert.equal(first.captured.status, 200);
    assert.match(first.captured.body, /SUMMARY:standup/);
    const etag = String(first.captured.headers.etag);
    assert.ok(etag.startsWith('W/"'));
    // The date the feed claims is the file's, so a subscriber that kept only
    // that can ask with `If-Modified-Since` instead of the validator.
    assert.match(
      String(first.captured.headers['last-modified']),
      /^\w{3}, \d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/,
    );
    assert.equal(first.captured.headers['content-type'], 'text/calendar; charset=utf-8');
    // A subscriber polls on its own schedule, so nothing may be cached for it.
    assert.equal(first.captured.headers['cache-control'], 'no-cache');

    // Reading the same files again is the same answer, and the answer says so
    // cheaply: a five-minute refresh costs one small `304`.
    const again = await call(
      config,
      noAgents,
      'GET',
      '/calendar/k7Qp2/event.ics',
      undefined,
      { 'if-none-match': etag },
    );
    assert.equal(again.captured.status, 304);
    assert.equal(again.captured.body, '');

    // The same question in the older spelling: a subscriber that kept the date
    // rather than the validator asks with `If-Modified-Since`.
    const byDate = await call(config, noAgents, 'GET', '/calendar/k7Qp2/event.ics', undefined, {
      'if-modified-since': String(first.captured.headers['last-modified']),
    });
    assert.equal(byDate.captured.status, 304);
    assert.equal(byDate.captured.body, '');
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('answers a wrong token like a missing address, over HTTP too', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-published-'));
  try {
    const result = await call(
      configWith({ calendarToken: 'k7Qp2', defaultWorkingDirectory: workspace }),
      noAgents,
      'GET',
      '/calendar/guessing/event.ics',
    );

    assert.equal(result.captured.status, 404);
    assert.deepEqual(result.json(), { error: '没有这个地址。' });
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('turns publishing on from the application, with no environment variable', async () => {
  /*
   * The switch a packaged application needs: the service writes the token beside
   * the workspace, answers with the addresses, and serves them straight away —
   * no restart, and nothing for the user to put in a shell.
   */
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-published-'));
  try {
    mkdirSync(join(workspace, 'notes'), { recursive: true });
    writeFileSync(
      join(workspace, 'notes', '周报.org'),
      ['#+TITLE: 周报', '', '* 会议记录', '  <2026-09-14 Mon 11:00-12:00> standup', ''].join('\n'),
      'utf8',
    );
    const config = configWith({ defaultWorkingDirectory: workspace });

    const off = await call(config, noAgents, 'GET', '/calendar/feeds');
    assert.equal(off.json().enabled, false);
    assert.equal(off.json().source, 'off');

    const on = await call(config, noAgents, 'POST', '/calendar/publish', { enabled: true });
    assert.equal(on.captured.status, 200);
    const state = on.json() as {
      enabled: boolean;
      source: string;
      feeds: readonly { source: string; url: string }[];
    };
    assert.equal(state.enabled, true);
    assert.equal(state.source, 'workspace');
    assert.equal(state.feeds.length, 4);
    const token = /\/calendar\/([0-9a-f]{32})\//.exec(state.feeds[0]?.url ?? '')?.[1];
    assert.ok(token !== undefined, String(state.feeds[0]?.url));

    // The file is what the next request reads, so the feed answers at once.
    assert.match(
      readFileSync(join(workspace, '.orgdown', 'calendar.json'), 'utf8'),
      new RegExp(token as string),
    );
    const feed = await call(config, noAgents, 'GET', `/calendar/${token}/event.ics`);
    assert.equal(feed.captured.status, 200);
    assert.match(feed.captured.body, /SUMMARY:standup/);

    // Rotating is the answer to a leaked address: the old one stops answering.
    const rotated = await call(config, noAgents, 'POST', '/calendar/publish', {
      enabled: true,
      rotate: true,
    });
    const nextToken = /\/calendar\/([0-9a-f]{32})\//.exec(
      (rotated.json().feeds as readonly { url: string }[])[0]?.url ?? '',
    )?.[1];
    assert.notEqual(nextToken, token);
    assert.equal((await call(config, noAgents, 'GET', `/calendar/${token}/event.ics`)).captured.status, 404);
    assert.equal((await call(config, noAgents, 'GET', `/calendar/${nextToken}/event.ics`)).captured.status, 200);

    // And off again means off: no addresses, and nothing answering.
    const stopped = await call(config, noAgents, 'POST', '/calendar/publish', { enabled: false });
    assert.equal(stopped.json().enabled, false);
    assert.deepEqual(stopped.json().feeds, []);
    assert.equal((await call(config, noAgents, 'GET', `/calendar/${nextToken}/event.ics`)).captured.status, 404);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('cannot turn off a service whose token came from the environment', async () => {
  /*
   * The operator's override wins, and the answer says so — a dialog that claimed
   * to have switched publishing off while the feed still answered would be
   * lying about the one thing this screen exists to be honest about.
   */
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-published-'));
  try {
    const config = configWith({ calendarToken: 'from-the-env', defaultWorkingDirectory: workspace });

    const stopped = await call(config, noAgents, 'POST', '/calendar/publish', { enabled: false });

    assert.equal(stopped.json().enabled, true);
    assert.equal(stopped.json().source, 'env');
    assert.equal((await call(config, noAgents, 'GET', '/calendar/from-the-env/event.ics')).captured.status, 200);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('refuses the switch when it has nowhere to remember it', async () => {
  const result = await call(configWith(), noAgents, 'POST', '/calendar/publish', { enabled: true });

  assert.equal(result.captured.status, 409);
  assert.match(String(result.json().error), /ORGDOWN_WORKSPACE/);
});

test('reaches only the read-only feed from the network, and only when asked', async () => {
  /*
   * The switch exists so a phone can subscribe (`ADR-0037` §4). What it must
   * never do is open the rest of the service: `/agents/run` spawns the user's own
   * CLI, `/capture` writes their journal, and neither is a calendar.
   */
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-lan-'));
  try {
    mkdirSync(join(workspace, 'notes'), { recursive: true });
    writeFileSync(
      join(workspace, 'notes', '周报.org'),
      ['#+TITLE: 周报', '', '* 会议记录', '  <2026-09-14 Mon 11:00-12:00> standup', ''].join('\n'),
      'utf8',
    );
    const config = configWith({ calendarToken: 'k7Qp2', defaultWorkingDirectory: workspace });
    const fromTheLan = { host: '192.168.1.24:3000' };

    // Off by default: the network gets the same refusal as any other stranger.
    const closed = await call(
      config,
      noAgents,
      'GET',
      '/calendar/k7Qp2/event.ics',
      undefined,
      fromTheLan,
    );
    assert.equal(closed.captured.status, 403);

    // Asked for, with the right address and the right token: the feed answers.
    const on = await call(config, noAgents, 'POST', '/calendar/publish', {
      enabled: true,
      lan: true,
    });
    assert.equal(on.json().lan !== null && (on.json().lan as { enabled: boolean }).enabled, true);
    const wifi = await call(
      config,
      noAgents,
      'GET',
      '/calendar/k7Qp2/event.ics',
      undefined,
      fromTheLan,
    );
    assert.equal(wifi.captured.status, 200);
    assert.match(wifi.captured.body, /SUMMARY:standup/);

    // Everything else stays out of reach, whatever the token is.
    for (const [method, path] of [
      ['POST', '/agents/run'],
      ['POST', '/capture'],
      ['GET', '/calendar/feeds'],
      ['GET', '/health'],
    ] as const) {
      const refused = await call(config, noAgents, method, path, undefined, fromTheLan);
      assert.equal(refused.captured.status, 403, `${method} ${path}`);
    }

    // And a wrong token buys nothing: the guard refuses before routing, so the
    // network cannot even learn which addresses exist.
    const guessed = await call(
      config,
      noAgents,
      'GET',
      '/calendar/guessing/event.ics',
      undefined,
      fromTheLan,
    );
    assert.equal(guessed.captured.status, 403);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test('keeps the network switch as it found it when publishing is turned off', async () => {
  /*
   * Two decisions, one file: the token says whether the feeds exist and the
   * switch says who may reach them. Turning publishing off must not quietly
   * close the network, and turning it back on must not quietly open it.
   */
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-lan-'));
  try {
    const config = configWith({ defaultWorkingDirectory: workspace });
    await call(config, noAgents, 'POST', '/calendar/publish', { enabled: true, lan: true });
    const off = await call(config, noAgents, 'POST', '/calendar/publish', { enabled: false });

    assert.equal(
      (off.json().lan as { enabled: boolean }).enabled,
      true,
      'the answer still says the network may reach the feeds',
    );

    const on = await call(config, noAgents, 'POST', '/calendar/publish', { enabled: true });
    assert.equal((on.json().lan as { enabled: boolean }).enabled, true);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

/** A workspace holding one note. */
const workspaceWithNote = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-share-route-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'notes'), { recursive: true });
  writeFileSync(join(root, 'notes/reading.org'), '#+TITLE: Reading notes\n\n间隔重复\n');
  return root;
};

test('publishes a note, serves the page, and takes it back', async (t) => {
  const workspace = workspaceWithNote(t);
  const config = configWith({ defaultWorkingDirectory: workspace });

  // Publishing answers with the state that resulted, so the caller never has to
  // guess whether it worked.
  const published = await call(config, {}, 'POST', '/share/publish', { slug: 'reading' });
  assert.equal(published.captured.status, 200);
  const links = published.json().links as readonly { slug: string; url: string }[];
  assert.equal(links.length, 1);
  assert.equal(links[0]?.slug, 'reading');

  const path = new URL(links[0]?.url as string).pathname;
  const page = await call(config, {}, 'GET', path);
  assert.equal(page.captured.status, 200);
  assert.match(String(page.captured.headers['Content-Type']), /text\/html/u);
  assert.match(page.captured.body, /间隔重复/u);
  assert.equal(page.captured.headers['X-Robots-Tag'], 'noindex, nofollow');

  // A different address is a missing page, not a hint that something is there.
  const wrong = await call(config, {}, 'GET', path.replace(/\/[0-9a-f]+\//u, '/0000/'));
  assert.equal(wrong.captured.status, 404);

  const revoked = await call(config, {}, 'POST', '/share/revoke', { slug: 'reading' });
  assert.equal(revoked.captured.status, 200);
  assert.deepEqual(revoked.json().links, []);
  assert.equal((await call(config, {}, 'GET', path)).captured.status, 404);
});

test('the network reaches published pages only when the workspace said so', async (t) => {
  const workspace = workspaceWithNote(t);
  const config = configWith({ defaultWorkingDirectory: workspace });
  const published = await call(config, {}, 'POST', '/share/publish', { slug: 'reading' });
  const path = new URL((published.json().links as readonly { url: string }[])[0]?.url as string).pathname;

  // A request from off the machine is refused while the switch is off — and so
  // is everything else the service can do.
  const offMachine = { host: '192.168.1.9:5174' };
  assert.equal((await call(config, {}, 'GET', path, undefined, offMachine)).captured.status, 403);
  assert.equal(
    (await call(config, {}, 'POST', '/agents/run', { prompt: 'hi' }, offMachine)).captured.status,
    403,
  );

  await call(config, {}, 'POST', '/share/publish', { slug: 'reading', lan: true });

  // With it on, the page is reachable and a write still is not (`ADR-0050`).
  assert.equal((await call(config, {}, 'GET', path, undefined, offMachine)).captured.status, 200);
  assert.equal(
    (await call(config, {}, 'POST', '/agents/run', { prompt: 'hi' }, offMachine)).captured.status,
    403,
  );
});

test('serves an attachment to a published page, and not to anyone else', async (t) => {
  const workspace = workspaceWithNote(t);
  mkdirSync(join(workspace, 'journal/attachments'), { recursive: true });
  writeFileSync(join(workspace, 'journal/attachments/a.png'), new Uint8Array([1, 2, 3]));
  const config = configWith({ defaultWorkingDirectory: workspace });
  const published = await call(config, {}, 'POST', '/share/publish', { slug: 'reading' });
  const base = new URL((published.json().links as readonly { url: string }[])[0]?.url as string).pathname;

  const file = await call(config, {}, 'GET', `${base.replace('/reading', '')}/asset/journal/attachments/a.png`);
  assert.equal(file.captured.status, 200);
  assert.equal(file.captured.headers['Content-Type'], 'image/png');

  // The token is what reaches the workspace, so a wrong one reaches nothing.
  const stranger = await call(config, {}, 'GET', `/share/0000/asset/journal/attachments/a.png`);
  assert.equal(stranger.captured.status, 404);
});

test('a published address cannot walk out of the workspace', async (t) => {
  /*
   * A workspace inside a directory of its own, with a file **beside** it: a
   * traversal that is refused and a traversal that is impossible look the same
   * on disk, so the file next door has to exist for this test to mean anything
   * (the first version of it did not, and passed with the guard removed).
   */
  const parent = mkdtempSync(join(tmpdir(), 'orgdown-share-outside-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const workspace = join(parent, 'workspace');
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(join(workspace, 'notes/reading.org'), '#+TITLE: Reading notes\n\n间隔重复\n');
  writeFileSync(join(parent, 'outside.org'), 'not this workspace');

  mkdirSync(join(workspace, 'journal/attachments'), { recursive: true });
  writeFileSync(join(workspace, 'journal/attachments/a.png'), new Uint8Array([1, 2, 3]));
  const config = configWith({ defaultWorkingDirectory: workspace });
  const published = await call(config, {}, 'POST', '/share/publish', { slug: 'reading' });
  const base = new URL((published.json().links as readonly { url: string }[])[0]?.url as string)
    .pathname;
  const root = base.replace('/reading', '');

  // The control: the shape the page itself uses still works.
  const asset = await call(config, {}, 'GET', `${root}/asset/journal/attachments/a.png`);
  assert.equal(asset.captured.status, 200);

  /*
   * And the shapes a caller writes when they want a file the note does not have.
   * The route's pattern is `asset/.+`, so what refuses them is the handler — and
   * this is the layer the measurement ran on (against the real service, with
   * `--path-as-is` so the client does not tidy the path first).
   */
  for (const path of [
    `${root}/asset/../outside.org`,
    `${root}/asset/%2e%2e/outside.org`,
    `${root}/asset/../../etc/hosts`,
    `${root}/asset//etc/hosts`,
    `${root}/asset/journal/../../outside.org`,
  ]) {
    const refused = await call(config, {}, 'GET', path);
    assert.equal(refused.captured.status, 404, path);
  }
});

test('a deadline closes a published page, and a password opens it again', async (t) => {
  const workspace = workspaceWithNote(t);
  const config = configWith({ defaultWorkingDirectory: workspace });

  const published = await call(config, {}, 'POST', '/share/publish', {
    slug: 'reading',
    expiresInDays: 7,
    password: 'let me in',
  });
  const link = (published.json().links as readonly { url: string; expiresAt: string; locked: boolean }[])[0];
  // The dialog is told what it may show, and never the password itself.
  assert.equal(link?.locked, true);
  assert.ok(link?.expiresAt !== null && link?.expiresAt !== undefined);
  const path = new URL(link?.url as string).pathname;

  // Without the password the page is a form, not the note.
  const locked = await call(config, {}, 'GET', path);
  assert.equal(locked.captured.status, 200);
  assert.match(locked.captured.body, /需要密码/u);
  assert.doesNotMatch(locked.captured.body, /间隔重复/u);

  const wrong = await call(config, {}, 'POST', `${path}/unlock`, undefined, {
    'content-type': 'application/x-www-form-urlencoded',
  });
  assert.equal(wrong.captured.status, 401);

  const opened = await call(config, {}, 'POST', `${path}/unlock`, { password: 'let me in' }, {
    // Node lower-cases header names, and the route reads them as it gets them.
    'content-type': 'application/json',
  });
  assert.equal(opened.captured.status, 303);
  const cookie = String(opened.captured.headers['Set-Cookie']).split(';')[0] as string;
  assert.match(cookie, /^orgdown_share=/u);

  const page = await call(config, {}, 'GET', path, undefined, { cookie });
  assert.equal(page.captured.status, 200);
  assert.match(page.captured.body, /间隔重复/u);

  // And the deadline is a date, not a promise: a share that expired yesterday is
  // gone even to someone who has the password.
  await call(config, {}, 'POST', '/share/publish', { slug: 'reading', expiresInDays: -1 });
  assert.equal((await call(config, {}, 'GET', path, undefined, { cookie })).captured.status, 404);
});

test('lists what is installed, and refuses a run the manifest did not allow', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-plugin-route-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  mkdirSync(join(workspace, '.orgdown/plugins/orgdown-srs'), { recursive: true });
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(join(workspace, 'notes/reading.org'), '#+TITLE: Reading\n\n间隔重复\n');
  writeFileSync(
    join(workspace, '.orgdown/plugins/orgdown-srs/plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      /*
       * Nothing declared: the plugin can be listed, and a run that wants a file
       * is refused. What it *may* do when it declares something is
       * `run.test.ts`'s subject.
       */
      permissions: [],
    }),
  );
  writeFileSync(
    join(workspace, '.orgdown/plugins.json'),
    JSON.stringify({ version: 1, enabled: ['orgdown-srs'] }),
  );

  const config = configWith({ defaultWorkingDirectory: workspace });
  const listed = await call(config, {}, 'GET', '/plugins');
  assert.equal(listed.captured.status, 200);
  const plugins = listed.json().plugins as readonly { id: string; enabled: boolean; permissions: string[] }[];
  assert.deepEqual(plugins, [
    {
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      description: '',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: [],
      triggers: [],
      enabled: true,
      config: {},
      configFile: '.orgdown/plugins/orgdown-srs/config.json',
      lastRun: null,
      lastRunFile: '.orgdown/plugins/orgdown-srs/last-run',
      schedule: null,
      engines: null,
      compatible: true,
    },
  ]);

  /*
   * The permission is checked before the process exists: a plugin that did not
   * ask for the file is not started and then told no (`ADR-0003` §3).
   */
  const spawn = () => {
    throw new Error('a refused run must not start a process');
  };
  const refused = await call(
    config,
    { spawnImpl: spawn as unknown as NonNullable<ServerOverrides['spawnImpl']> },
    'POST',
    '/plugins/run',
    { id: 'orgdown-srs', path: 'notes/reading.org' },
  );
  assert.equal(refused.captured.status, 403);
  assert.match(String((refused.json() as { error: string }).error), /workspace:read/u);

  // A plugin nobody installed is not found, and says which id.
  const missing = await call(config, {}, 'POST', '/plugins/run', { id: 'ghost' });
  assert.equal(missing.captured.status, 404);

  /*
   * Enabling is the user's decision about trust, and it is written beside the
   * workspace so it travels with the notes (`ADR-0065`) — the route exists so
   * the application can make it, and nothing else can.
   */
  const enabled = await call(config, {}, 'POST', '/plugins/enable', {
    id: 'orgdown-srs',
    enabled: false,
  });
  assert.equal(enabled.captured.status, 200);
  assert.equal((enabled.json() as { plugins: readonly { enabled: boolean }[] }).plugins[0]?.enabled, false);

  const unknown = await call(config, {}, 'POST', '/plugins/enable', {
    id: 'ghost',
    enabled: true,
  });
  assert.equal(unknown.captured.status, 404);

  /*
   * Taking one off the list (`ADR-0125` §5.5): the name goes, the program stays,
   * and the answer says where it is — deleting a folder out of somebody's
   * workspace is not this application's act.
   */
  await call(config, {}, 'POST', '/plugins/enable', { id: 'orgdown-srs', enabled: true });
  const uninstalled = await call(config, {}, 'POST', '/plugins/uninstall', { id: 'orgdown-srs' });
  assert.equal(uninstalled.captured.status, 200);
  assert.equal(
    (uninstalled.json() as { folder: string }).folder,
    '.orgdown/plugins/orgdown-srs',
  );
  assert.equal(
    (uninstalled.json() as { plugins: readonly { enabled: boolean }[] }).plugins[0]?.enabled,
    false,
  );
  assert.equal((await call(config, {}, 'POST', '/plugins/uninstall', { id: 'ghost' })).captured.status, 404);

  /*
   * The trigger route (`ADR-0134`): the application says an event happened, and
   * the answer is who woke. This plugin declared no trigger, so nobody does —
   * and the route still answers rather than treating an idle event as a fault.
   */
  const nobody = await call(config, {}, 'POST', '/plugins/trigger', {
    event: 'capture',
    entry: { id: 'entry-1', day: '2026-09-07', content: '买牛奶' },
  });
  assert.equal(nobody.captured.status, 200);
  assert.deepEqual(nobody.json(), { results: [] });

  const nonsense = await call(config, {}, 'POST', '/plugins/trigger', { event: 'later' });
  assert.equal(nonsense.captured.status, 400);

  /*
   * A plugin's own settings (`F-DP-003` US3.4): the host writes what it is given
   * beside the plugin, and refuses a shape a key/value editor could not have
   * produced — a nested object is a structure the editor cannot show.
   */
  const configured = await call(config, {}, 'POST', '/plugins/config', {
    id: 'orgdown-srs',
    config: { unit: 'words' },
  });
  assert.equal(configured.captured.status, 200);
  assert.equal(
    String(
      (configured.json() as { plugins: readonly { config: { unit?: string } }[] }).plugins[0]
        ?.config.unit,
    ),
    'words',
  );
  assert.match(
    String(
      (await import('node:fs')).readFileSync(
        join(workspace, '.orgdown/plugins/orgdown-srs/config.json'),
        'utf8',
      ),
    ),
    /"unit": "words"/u,
  );

  const nested = await call(config, {}, 'POST', '/plugins/config', {
    id: 'orgdown-srs',
    config: { nested: { a: 1 } },
  });
  assert.equal(nested.captured.status, 400);
});

test('publishing can ask to be found, and the list says which it is', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-share-index-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(join(workspace, 'notes/reading.org'), '#+TITLE: Reading notes\n\nbody\n');
  const config = configWith({ defaultWorkingDirectory: workspace });

  const kept = await call(config, {}, 'POST', '/share/publish', { slug: 'reading' });
  const keptLink = (kept.json() as { links: readonly { indexable: boolean }[] }).links[0];
  // Default off (`F-OI-004` AC11, `ADR-0066`).
  assert.equal(keptLink?.indexable, false);

  const offered = await call(config, {}, 'POST', '/share/publish', {
    slug: 'reading',
    indexable: true,
  });
  const offeredLink = (offered.json() as { links: readonly { indexable: boolean }[] }).links[0];
  assert.equal(offeredLink?.indexable, true);
});

test('the network cannot start a plugin', async (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'orgdown-plugin-net-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const config = configWith({ defaultWorkingDirectory: workspace });

  // Even with published content opened to the LAN, a plugin run is refused: the
  // exception is a pattern (`ADR-0037`, `ADR-0050`), not a switch.
  await call(config, {}, 'POST', '/share/publish', { slug: 'reading', lan: true });

  const offMachine = { host: '192.168.1.9:5174' };
  assert.equal(
    (await call(config, {}, 'POST', '/plugins/run', { id: 'orgdown-srs' }, offMachine)).captured.status,
    403,
  );
  assert.equal((await call(config, {}, 'GET', '/plugins', undefined, offMachine)).captured.status, 403);
  assert.equal(
    (
      await call(config, {}, 'POST', '/plugins/enable', { id: 'orgdown-srs', enabled: true }, offMachine)
    ).captured.status,
    403,
  );
  // Uninstalling is a decision about what may run here, so it is loopback-only
  // for the same reason (`ADR-0023`).
  assert.equal(
    (await call(config, {}, 'POST', '/plugins/uninstall', { id: 'orgdown-srs' }, offMachine)).captured
      .status,
    403,
  );
});
