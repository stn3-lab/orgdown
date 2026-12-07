import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readConfig, type ApiConfig } from './config.ts';
import { findExecutable, resolveAgentExecutable, resolveDefaultAgent } from './agents/detect.ts';
import {
  createCliAgentRunner,
  type SpawnLike,
} from './agents/cli-runner.ts';
import { describeAgents, handleAgentRun } from './agents/handler.ts';
import { handleCapture, type CaptureBody } from './capture/handler.ts';
import { captureIntoWorkspace } from './capture/journal-capture.ts';
import { handleClip, type ClipBody } from './capture/clip.ts';
import { handleTranscribe, type TranscribeBody } from './transcribe/handler.ts';
import { handleLinkTitle, type FetchLike as LinkFetchLike } from './links/title.ts';
import { expandArgs, transcribeFile } from './transcribe/runner.ts';
import { resolveTranscriber } from './transcribe/transcriber.ts';
import type { AgentRunner } from './agents/types.ts';
import { describeUntrustedRequest, isLoopbackAddress } from './request-guard.ts';
import { readStaticFile } from './web/static.ts';

/** Largest request body we will read, in bytes. */
const MAX_BODY_BYTES = 1_000_000;

/** Test seam: swap the PULL of agents and the way processes start. */
export interface ServerOverrides {
  /** Runners to use instead of spawning real processes. */
  readonly runners?: ReadonlyMap<string, AgentRunner>;
  /** `PATH` used to answer availability. */
  readonly pathValue?: string;
  /** Spawn implementation, injected in tests. */
  readonly spawnImpl?: SpawnLike;
  /**
   * `fetch`, injected in tests.
   *
   * The link-card route is the one place this service reaches the network on a
   * reader's behalf, so a test has to be able to answer without one.
   */
  readonly fetchImpl?: LinkFetchLike;
  /**
   * Address the socket is bound to, decided at startup.
   *
   * Not read by the request handler — which routes the network may reach is
   * decided per request (`ADR-0037` §4) — but it is part of what the service was
   * started with, so a test that opens a real socket says which one rather than
   * binding every interface by accident.
   */
  readonly bindHost?: string;
}

/**
 * Builds a runner per configured agent.
 *
 * The executable is resolved now so the run itself does not have to look it up
 * again; an agent that is missing is still registered, so the answer to "run
 * this" is a clear `503` rather than "unknown agent".
 *
 * @param config - Server configuration.
 * @param overrides - Test seam.
 * @returns Runners by agent id.
 */
const buildRunners = (config: ApiConfig, overrides: ServerOverrides): Map<string, AgentRunner> => {
  if (overrides.runners !== undefined) {
    return new Map(overrides.runners);
  }

  return new Map(
    config.agents.map((definition): [string, AgentRunner] => {
      const executable = resolveAgentExecutable(definition, overrides.pathValue);
      return [
        definition.id,
        createCliAgentRunner({
          definition,
          timeoutMs: config.timeoutMs,
          ...(executable === null ? {} : { executable }),
          ...(overrides.spawnImpl === undefined ? {} : { spawnImpl: overrides.spawnImpl }),
        }),
      ];
    }),
  );
};

/**
 * The agent that answers when a request does not name one.
 *
 * Resolved per request rather than frozen at startup, so a user who installs
 * Codex while the bridge is running gets it without a restart.
 *
 * @param config - Server configuration.
 * @param overrides - Test seam; injected runners define what can be chosen.
 * @returns The agent id to use as the default.
 */
const defaultAgentFor = (config: ApiConfig, overrides: ServerOverrides): string =>
  resolveDefaultAgent(config.agents, config.defaultAgent, {
    ...(overrides.pathValue === undefined ? {} : { pathValue: overrides.pathValue }),
    ...(overrides.runners === undefined ? {} : { candidates: new Set(overrides.runners.keys()) }),
  });

/**
 * Reads and parses a JSON request body.
 * @param request - Incoming request.
 * @param limit - Largest body to accept; the default serves every ordinary route.
 * @returns The parsed body, or `null` when it is not usable.
 */
const readJsonBody = async (
  request: IncomingMessage,
  limit: number = MAX_BODY_BYTES,
): Promise<Record<string, unknown> | null> => {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > limit) {
      return null;
    }
    chunks.push(buffer);
  }

  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/**
 * Sends a JSON response.
 * @param response - Response to write to.
 * @param status - HTTP status.
 * @param body - Value to serialise.
 */
const sendJson = (response: ServerResponse, status: number, body: unknown): void => {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  });
  response.end(payload);
};

/**
 * Builds the request handler.
 *
 * Separate from the listener so routing can be exercised without binding a
 * port, which is also what keeps this service dependency-free.
 *
 * @param config - Configuration to serve with.
 * @param overrides - Test seam.
 * @returns The handler.
 */
export const createRequestHandler =
  (config: ApiConfig, overrides: ServerOverrides = {}) =>
  async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = request.url ?? '/';

    /*
     * Who may talk to this service at all, decided before anything is read
     * (`ADR-0023`). A refusal costs the caller nothing but the answer: the body
     * is never parsed, no agent is started and no file is written, because the
     * requests this turns away are exactly the ones whose side effects would be
     * the whole point of making them.
     */
    const path = url.split('?')[0] ?? url;
    /*
     * Where the request came from is passed with the headers, because the
     * headers are the caller's own words (`ADR-0023`), and the socket's address
     * decides too: the service listens on loopback only, and a peer that is not
     * this machine is refused even if it found a way in.
     */
    const peer = request.socket?.remoteAddress;
    const refusal = describeUntrustedRequest({
      ...request.headers,
      ...(peer === undefined ? {} : { peer }),
    });
    if (refusal !== null) {
      /*
       * A clip is the one thing a **page** may ask for (`ADR-0249`). A
       * bookmarklet runs in somebody else's page, so its request carries that
       * page's origin — which is exactly what this guard is for — and the door
       * stays as narrow as it can be: the route itself demands the workspace's
       * token before it reads anything else, and the peer still has to be this
       * machine, so the network gets the same 403 as everything else here.
       */
      const onClip =
        path === '/clip' &&
        request.method === 'POST' &&
        (peer === undefined || isLoopbackAddress(peer));
      if (!onClip) {
        sendJson(response, 403, { error: refusal });
        return;
      }
    }

    // Deliberately terse: liveness should not advertise configuration.
    if (request.method === 'GET' && url === '/health') {
      sendJson(response, 200, { status: 'ok' });
      return;
    }

    if (request.method === 'GET' && url === '/agents') {
      sendJson(response, 200, {
        agents: describeAgents(config.agents, overrides.pathValue),
        defaultAgent: defaultAgentFor(config, overrides),
      });
      return;
    }

    if (request.method === 'POST' && url === '/agents/run') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const runners = buildRunners(config, overrides);
      const result = await handleAgentRun(body, {
        runners,
        defaultAgent: defaultAgentFor(config, overrides),
        defaultWorkingDirectory: config.defaultWorkingDirectory,
      });
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * Capture for the runs where no window is open (`F-CI-004`, ADR-0012 §4).
     * The write goes through the core journal functions, so a bucket written
     * here is the same file the interface writes.
     */
    /*
     * A link card (`F-OE-006` AC3, `ADR-0217`): the page cannot fetch another
     * origin, and the reader asked for this one — pressing the affordance in
     * their own note is the consent (`ADR-0036`). It reads one `<title>` and
     * writes nothing, and it is reachable from this machine only, because the
     * answer is about a request somebody here made.
     */
    if (request.method === 'POST' && url === '/links/title') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const result = await handleLinkTitle(body, {
        ...(overrides.fetchImpl === undefined ? {} : { fetchImpl: overrides.fetchImpl }),
      });
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * A clip from a page (`ADR-0249`). It comes in through the same writer a
     * capture does, and what a page may reach stops at the token: with the right
     * one this writes one entry, and with anything else it is refused before the
     * body is read.
     */
    if (request.method === 'POST' && url === '/clip') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const result = await handleClip(body as ClipBody, {
        workspace: config.defaultWorkingDirectory,
        capture: captureIntoWorkspace,
      });
      /*
       * A bookmarklet has to be able to *read* this answer to tell the person
       * what happened (`mode: 'cors'`), and the token is what decides whether
       * there is anything to read. Nothing else about this route is open.
       */
      response.setHeader('Access-Control-Allow-Origin', '*');
      sendJson(response, result.status, result.body);
      return;
    }

    if (request.method === 'POST' && url === '/capture') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const result = await handleCapture(body as CaptureBody, {
        workspace: config.defaultWorkingDirectory,
        capture: captureIntoWorkspace,
      });
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * Speech to text (`F-CI-005`). The program is the user's, the audio never
     * leaves the machine, and the bridge only carries the file to it — which is
     * why this is an endpoint and not a page feature: a browser cannot run it.
     */
    if (request.method === 'POST' && url === '/transcribe') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const workspace = config.defaultWorkingDirectory;
      /*
       * Which program transcribes is decided now, not at startup (`ADR-0164`):
       * the workspace setting is read per request, so choosing one in the
       * application takes effect on the next recording.
       */
      const resolved = await resolveTranscriber({
        workspace,
        fromEnvironment: config.transcriber,
      });
      const result = await handleTranscribe(body as TranscribeBody, {
        workspace,
        isConfigured: resolved.engine !== null,
        refusal: resolved.refusal,
        transcribe: async (path) => {
          const engine = resolved.engine;
          if (engine === null || workspace === null) {
            return null;
          }
          const file = join(workspace, path);
          if (!existsSync(file)) {
            return null;
          }
          return transcribeFile({
            command: findExecutable(engine.definition.command) ?? engine.definition.command,
            args: expandArgs(engine.definition.args, file),
            // A transcriber gets its own, longer budget: it is not an agent
            // answering a prompt.
            timeoutMs: config.transcriberTimeoutMs,
          });
        },
      });
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * The built web app, when this service is also its origin (see
     * `web/static.ts`). The API routes above win, so the renderer's `/agents`
     * calls land here rather than in the file server.
     */
    if (config.webRoot !== null && (request.method === 'GET' || request.method === 'HEAD')) {
      const file = await readStaticFile(url, config.webRoot);
      if (file !== null) {
        response.writeHead(200, {
          'content-type': file.contentType,
          'content-length': file.body.byteLength,
        });
        response.end(request.method === 'HEAD' ? undefined : file.body);
        return;
      }
    }

    sendJson(response, 404, { error: 'Not found.' });
  };

/**
 * Creates the HTTP server.
 * @param config - Configuration to serve with.
 * @param overrides - Test seam.
 * @returns The server, not yet listening.
 */
export const createApiServer = (config: ApiConfig, overrides: ServerOverrides = {}) =>
  createServer((request, response) => {
    void createRequestHandler(config, overrides)(request, response);
  });

/** Starts the service when this module is the entry point. */
const start = async (): Promise<void> => {
  const config = readConfig();
  /*
   * Loopback only. The service runs the user's agents and writes into their
   * journal, so it is a thing this machine talks to, not a thing the network
   * does (`ADR-0023`).
   */
  const bindHost = '127.0.0.1';
  const server = createApiServer(config, { bindHost });

  server.listen(config.port, bindHost, () => {
    const available = describeAgents(config.agents).filter((agent) => agent.available);
    // Names, never credentials — there are none to leak, which is the point.
    console.log(`OrgDown agent bridge listening on ${config.port}`);
    if (config.webRoot !== null) {
      console.log(`Serving the web app from ${config.webRoot} at http://127.0.0.1:${config.port}`);
    }
    console.log(
      `Agents found: ${available.map((agent) => agent.id).join(', ') || 'none — install one to enable AI features'}`,
    );
  });

  server.on('error', (error) => {
    console.error('OrgDown agent bridge failed to start.', error);
    process.exitCode = 1;
  });
};

/*
 * Only listen when run directly, so importing this module is inert.
 *
 * Compared by URL rather than by file name: the desktop shell runs a *bundled*
 * copy of this file (`apps/desktop/scripts/build-service.mjs`, `ADR-0076`),
 * whose name is `server.js` — which a `/server\.ts$/` test would quietly refuse
 * to start, leaving a packaged application that opens no window and prints
 * nothing.
 */
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void start();
}
