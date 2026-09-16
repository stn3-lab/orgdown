import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequestHandler, type ServerOverrides } from './server.ts';
import type { ApiConfig } from './config.ts';

/**
 * What the network may reach when the workspace opened its calendar (`ADR-0037`
 * §4, `ADR-0237`).
 *
 * The switch rebinds the socket to every interface, so from that moment the
 * service is on the network and the only thing keeping the rest of it out is the
 * request guard. This test is that boundary written down: **every route the
 * service answers is refused to a peer that is not this machine**, and the one
 * read-only thing the switch is for — a published feed with the right token — is
 * served.
 *
 * The list of routes is checked against the literals in `server.ts`, so a route
 * added to the service and not added here fails the suite rather than quietly
 * becoming reachable. (Two routes are patterns rather than literals — a feed and
 * a published page — and they are the exception this test asserts.)
 */

/** A peer that is not this machine. */
const LAN_PEER = '192.168.31.160';

/** Every static route the service answers, with a body where one is needed. */
const ROUTES: ReadonlyArray<readonly [string, string, unknown]> = [
  ['GET', '/health', undefined],
  ['GET', '/agents', undefined],
  ['POST', '/agents/run', { prompt: 'hi' }],
  ['POST', '/calendar/feed', { url: 'https://example.com/a.ics' }],
  ['GET', '/calendar/feeds', undefined],
  ['POST', '/calendar/publish', { token: 'x' }],
  ['POST', '/links/title', { url: 'https://example.com' }],
  ['GET', '/plugins', undefined],
  ['POST', '/plugins/run', { id: 'x' }],
  ['POST', '/plugins/trigger', { event: 'schedule' }],
  ['POST', '/plugins/import', { path: 'x', name: 'x' }],
  ['POST', '/plugins/enable', { id: 'x', enabled: false }],
  ['POST', '/plugins/config', { id: 'x', values: {} }],
  ['POST', '/plugins/uninstall', { id: 'x' }],
  ['GET', '/share/links', undefined],
  ['POST', '/share/publish', { slug: 'reading' }],
  ['POST', '/share/revoke', { slug: 'reading' }],
  ['POST', '/capture', { content: 'hi' }],
  /*
   * A clip is the one route a **page** may knock on (`ADR-0249`), and the
   * network is not a page: the guard's clip exception is for a loopback peer
   * only, so the row here is a 403 like every other one.
   */
  ['POST', '/clip', { token: 'x', url: 'https://example.com' }],
  ['POST', '/transcribe', { path: 'x' }],
];

/** The paths `server.ts` compares against, read out of the file itself. */
const routesInSource = (): readonly string[] => {
  const source = readFileSync(new URL('./server.ts', import.meta.url), 'utf8');
  const found = new Set<string>();
  for (const match of source.matchAll(/(?:url|path)\s*===\s*'(\/[^']*)'/gu)) {
    const literal = match[1];
    if (literal !== undefined) {
      found.add(literal);
    }
  }
  return [...found];
};

/** A request that arrived from another machine, with a loopback `Host`. */
const requestFromLan = (method: string, url: string, body: unknown): IncomingMessage => {
  const payload = body === undefined ? '' : JSON.stringify(body);
  return Object.assign(
    // A minimal readable stream, the way `server.test.ts` builds one.
    Readable.from(payload === '' ? [] : [Buffer.from(payload)]),
    {
      method,
      url,
      headers: {
        host: '127.0.0.1:3000',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
    },
    { socket: { remoteAddress: LAN_PEER } },
  ) as unknown as IncomingMessage;
};

/** Captures what the handler wrote. */
const responseCapture = () => {
  const captured = { status: 0, body: '' };
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
      return response;
    },
    end: (payload?: string) => {
      captured.body = payload ?? '';
      return response;
    },
  } as unknown as ServerResponse;
  return { captured, response };
};

/** A workspace with one journal day, so a feed has something to publish. */
const workspaceWithDay = (): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-lan-boundary-'));
  mkdirSync(join(root, 'journal', '2026'), { recursive: true });
  writeFileSync(
    join(root, 'journal', '2026', '2026-09-17.org'),
    `#+TITLE: 2026-09-17\n\n* 2026-09-17\n** 09:00 x\n   一件事\n`,
    'utf8',
  );
  return root;
};

const configFor = (workspace: string): ApiConfig => ({
  port: 0,
  agents: [{ id: 'codex', label: 'Codex CLI', command: 'codex', args: ['exec', '{prompt}'] }],
  defaultAgent: 'codex',
  defaultWorkingDirectory: workspace,
  timeoutMs: 1000,
  transcriber: null,
  transcriberTimeoutMs: 30_000,
  webRoot: null,
  calendarToken: 'tok',
  calendarLan: true,
});

test('every route the service answers is refused to the network, except one feed', async (t) => {
  const workspace = workspaceWithDay();
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const config = configFor(workspace);
  const noAgents: ServerOverrides = { runners: new Map() };

  for (const [method, path, body] of ROUTES) {
    const capture = responseCapture();
    await createRequestHandler(config, noAgents)(
      requestFromLan(method, path, body),
      capture.response,
    );
    assert.equal(capture.captured.status, 403, `${method} ${path}`);
  }

  // The control: the one read-only thing the switch exists for still answers,
  // with the same forged-looking `Host` — because the address is right and the
  // token is right.
  const feed = responseCapture();
  await createRequestHandler(config, noAgents)(
    requestFromLan('GET', '/calendar/tok/planned.ics', undefined),
    feed.response,
  );
  assert.equal(feed.captured.status, 200);
  assert.match(feed.captured.body, /BEGIN:VCALENDAR/u);
});

test('the boundary list covers every route in the server', () => {
  const listed = new Set(ROUTES.map(([, path]) => path));
  const missing = routesInSource().filter((path) => !listed.has(path));

  assert.deepEqual(
    missing,
    [],
    `server.ts 里有这些路由不在边界表里：${missing.join(', ')}——加一条路由就要加一行`,
  );
});
