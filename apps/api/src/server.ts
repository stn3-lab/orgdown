import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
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
import { handleCalendarFeed, type FetchLike } from './calendar/feed.ts';
import { handleLinkTitle } from './links/title.ts';
import { CALENDAR_FEEDS, handleCalendarPublish } from './calendar/publish.ts';
import { preferredLanAddress } from './calendar/lan-address.ts';
import {
  generatePublishToken,
  publishTokenSource,
  readCalendarPublishFile,
  resolveCalendarLan,
  resolvePublishToken,
  writeCalendarPublishFile,
} from './calendar/publish-file.ts';
import { expandArgs, transcribeFile } from './transcribe/runner.ts';
import { resolveTranscriber } from './transcribe/transcriber.ts';
import type { AgentRunner } from './agents/types.ts';
import { resolveNetworkLan, writeNetworkLan } from './network.ts';
import {
  readSharedAsset,
  renderSharedNote,
  unlockSharedNote,
  type SharedPage,
} from './share/page.ts';
import { hashPassword } from './share/password.ts';
import {
  publishNoteShare,
  readShares,
  revokeNoteShare,
  updateNoteShare,
} from './share/shares.ts';
import {
  handlePluginImport,
  handlePluginList,
  handlePluginRun,
  handlePluginSetConfig,
  handlePluginSetEnabled,
  handlePluginUninstall,
  handlePluginTrigger,
} from './plugins/handler.ts';
import { PLUGIN_IMPORT_LIMIT_BYTES, runPlugin } from './plugins/run.ts';
import { listPlugins } from './plugins/registry.ts';
import { describeUntrustedRequest, isLoopbackAddress } from './request-guard.ts';
import { readStaticFile } from './web/static.ts';

/** Largest request body we will read, in bytes. */
const MAX_BODY_BYTES = 1_000_000;

/**
 * Largest body the import route will read, in bytes (`ADR-0163`).
 *
 * A file travels as base64 inside the JSON request, which is four bytes for
 * every three, so the ceiling has to be the file's own limit plus that
 * overhead — and the ceiling stays **on this route** rather than being raised
 * for everything: the other requests here are a few hundred bytes, and a
 * server that will read 36 MB from anybody is a server with a new way to be
 * made tired. The import's own limit is checked again where the file is
 * handed over (`PLUGIN_IMPORT_LIMIT_BYTES`), because that is the rule and this
 * is only the pipe.
 */
const MAX_IMPORT_BODY_BYTES = Math.ceil((PLUGIN_IMPORT_LIMIT_BYTES * 4) / 3) + 1_000_000;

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
   * The calendar connector is the one place this service reaches the network, so
   * a test has to be able to answer without one.
   */
  readonly fetchImpl?: FetchLike;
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
 * Reads a form body.
 *
 * The password form posts one field, and it posts a form rather than JSON
 * because it is a form: the page has to work in whatever browser the address was
 * sent to, without a script.
 *
 * @param request - Request to read.
 * @returns The fields, or `null` when the body could not be read.
 */
const readFormBody = async (request: IncomingMessage): Promise<Record<string, string> | null> => {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      return null;
    }
    chunks.push(buffer);
  }

  const fields: Record<string, string> = {};
  for (const pair of Buffer.concat(chunks).toString('utf8').split('&')) {
    if (pair === '') {
      continue;
    }
    const [key, ...rest] = pair.split('=');
    if (key === undefined) {
      continue;
    }
    try {
      fields[decodeURIComponent(key)] = decodeURIComponent(rest.join('=').replace(/\+/gu, ' '));
    } catch {
      return null;
    }
  }
  return fields;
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
 * What the service says about publishing, and the addresses it hands out.
 *
 * Read fresh on every request rather than captured at startup: the switch lives
 * in the workspace (`.orgdown/calendar.json`), and a user who turns publishing
 * on in the application must not have to restart the bridge to be believed.
 *
 * @param config - Server configuration.
 * @param host - The host the request came in under, which the addresses use.
 * @returns The state, in the shape the dialog and the routes both expect.
 */
const publishState = async (
  config: ApiConfig,
  host: string,
): Promise<{
  readonly enabled: boolean;
  readonly source: 'env' | 'workspace' | 'off';
  /**
   * Whether the network may reach the feeds, and the address to paste if so.
   *
   * Both are here rather than derived by the caller: the switch lives beside the
   * workspace and the address belongs to the machine, so the service is the only
   * part that knows either.
   */
  readonly lan: { readonly enabled: boolean; readonly address: string | null };
  readonly feeds: readonly {
    readonly source: string;
    readonly name: string;
    readonly description: string;
    readonly url: string;
  }[];
}> => {
  const workspace = config.defaultWorkingDirectory;
  const token = await resolvePublishToken(workspace, config.calendarToken);
  const source = await publishTokenSource(workspace, config.calendarToken);
  const lanEnabled = await resolveCalendarLan(workspace, config.calendarLan);
  const lanAddress = lanEnabled ? preferredLanAddress() : null;

  return {
    enabled: token !== null,
    source,
    lan: { enabled: lanEnabled, address: lanAddress },
    feeds:
      token === null
        ? []
        : CALENDAR_FEEDS.map((feed) => ({
            source: feed.source,
            name: feed.name,
            description: feed.description,
            url: `http://${host}/calendar/${token}/${feed.source}.ics`,
            // What a phone would paste. Absent when the LAN is off or the machine
            // has no network address, because a URL that cannot work is worse
            // than one that is not offered.
            ...(lanAddress === null
              ? {}
              : { lanUrl: `http://${lanAddress}:${config.port}/calendar/${token}/${feed.source}.ics` }),
          })),
  };
};

/**
 * The notes this workspace has published, and where they are reachable.
 *
 * The same shape the calendar's state has, for the same reason: the caller asked
 * to change something and the answer is the state that resulted, so nobody has
 * to guess whether it worked (`F-OI-004` AC7).
 *
 * @param config - Service configuration.
 * @param host - Host the request arrived on, for the loopback address.
 * @returns The links, and whether the network may reach them.
 */
const shareState = async (
  config: ApiConfig,
  host: string,
): Promise<{
  readonly links: readonly {
    readonly slug: string;
    readonly createdAt: string;
    /** When it stops working, ISO, or `null` for "until taken back". */
    readonly expiresAt: string | null;
    /** Whether the page asked to be found (`ADR-0066`). */
    readonly indexable: boolean;
    /**
     * Whether the page asks for a password before it shows anything.
     *
     * The hash itself never leaves the service; this is all a caller needs to
     * draw the state, and naming it after the door rather than after the key
     * keeps a secret scanner from reading it as one.
     */
    readonly locked: boolean;
    readonly url: string;
    readonly lanUrl?: string;
  }[];
  readonly lan: { readonly enabled: boolean; readonly address: string | null };
}> => {
  const workspace = config.defaultWorkingDirectory;
  const shares = await readShares(workspace);
  const lan = await resolveNetworkLan(workspace, config.calendarLan, () =>
    resolveCalendarLan(workspace, null),
  );
  const address = lan ? preferredLanAddress() : null;
  /*
   * The token is part of the address the user copies, so it is in the answer.
   * This route is loopback-only: the secret is being handed to the person at the
   * machine, not published by being mentioned.
   */
  const urlFor = (token: string, slug: string, at: string): string =>
    `http://${at}/share/${token}/${slug}`;

  return {
    links: shares.map((share) => ({
      slug: share.slug,
      createdAt: share.createdAt,
      expiresAt: share.expiresAt,
      indexable: share.indexable,
      locked: share.passwordHash !== null,
      url: urlFor(share.token, share.slug, host),
      ...(address === null
        ? {}
        : { lanUrl: urlFor(share.token, share.slug, `${address}:${config.port}`) }),
    })),
    lan: { enabled: lan, address },
  };
};

/**
 * Sends a published page or one of its attachments.
 *
 * @param response - Response to write.
 * @param page - What the share module decided.
 */
const sendShared = (response: ServerResponse, page: SharedPage): void => {
  response.writeHead(page.status, {
    'Content-Type': page.contentType,
    ...page.headers,
  });
  response.end(page.body);
};

/**
 * A date from an HTTP request header, when it is one.
 *
 * @param value - The header's value, as Node hands it over.
 * @returns The instant, or `null` when there is no date to read.
 */
const parseHttpDate = (value: string | readonly string[] | undefined): Date | null => {
  const text = Array.isArray(value) ? value[0] : value;
  if (typeof text !== 'string' || text === '') {
    return null;
  }
  const at = new Date(text);
  return Number.isNaN(at.getTime()) ? null : at;
};

/**
 * Sends a calendar feed.
 *
 * A subscriber polls on its own schedule, so the answer carries a validator and
 * no lifetime: `If-None-Match` makes a five-minute refresh cost one small
 * `304`, and `no-cache` keeps a proxy (or the browser) from handing out a copy
 * that is older than the files. The date it carries is the same fact in the
 * older spelling — when the records were written — so a subscriber holding only
 * that can ask with `If-Modified-Since` instead.
 *
 * @param response - Response to write to.
 * @param answer - The feed, or the `304` that says nothing changed.
 */
const sendCalendar = (
  response: ServerResponse,
  answer: {
    readonly status: 200 | 304;
    readonly text: string;
    readonly etag: string;
    readonly lastModified: Date | null;
  },
): void => {
  /*
   * The date the feed claims is when its records were last written, so a
   * subscriber that kept only the date asks the same question as one that kept
   * the validator — and both are answered without reading the workspace twice.
   * A feed with nothing in it has no date to give and sends none.
   */
  const lastModified =
    answer.lastModified === null ? {} : { 'last-modified': answer.lastModified.toUTCString() };
  if (answer.status === 304) {
    response.writeHead(304, { ...lastModified, etag: answer.etag, 'cache-control': 'no-cache' });
    response.end();
    return;
  }
  response.writeHead(200, {
    'content-type': 'text/calendar; charset=utf-8',
    'content-length': Buffer.byteLength(answer.text),
    ...lastModified,
    etag: answer.etag,
    'cache-control': 'no-cache',
  });
  response.end(answer.text);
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
     * headers are the caller's own words (`ADR-0023`): a socket on every
     * interface — which is what a workspace that opened its calendar to the
     * network gets — makes "a program that can already reach this port" mean
     * the whole network, so the peer address has to decide too.
     */
    const peer = request.socket?.remoteAddress;
    const refusal = describeUntrustedRequest({
      ...request.headers,
      ...(peer === undefined ? {} : { peer }),
    });
    if (refusal !== null) {
      /*
       * One exception, and it is as narrow as it can be: when a workspace has
       * asked for its calendar to be reachable over the network (`ADR-0037` §4),
       * a **read-only feed** may answer a request that arrived over the LAN. The
       * path has to be a feed, the method has to be `GET`, and the token has to
       * be the right one — so what the network can reach is one picture of a
       * calendar, never `/agents/run`, never a capture, never a write.
       */
      const feed = /^\/calendar\/([^/]+)\/[^/]+\.ics$/.exec(path);
      /*
       * A published note is the same kind of thing: a read-only page, reached by
       * an unguessable address, and only when the workspace said the network may
       * read what it publishes (`ADR-0050`). Anything else — a capture, an
       * agent, a write — stays loopback-only, which is the whole point of the
       * exception being a pattern rather than a flag.
       */
      const shared =
        /^\/share\/[0-9a-f]+\/(?:asset\/.+|[^/]+)$/.exec(path) ??
        /^\/share\/[0-9a-f]+\/[^/]+\/unlock$/.exec(path);
      const workspace = config.defaultWorkingDirectory;
      const lan = await resolveNetworkLan(workspace, config.calendarLan, async () => {
        return resolveCalendarLan(workspace, null);
      });
      const onFeed =
        feed !== null &&
        request.method === 'GET' &&
        lan &&
        feed[1] === (await resolvePublishToken(workspace, config.calendarToken));
      /*
       * The unlock is a `POST` because a form submits one, and it is allowed for
       * the same reason a feed is: it is read-only in effect — it writes nothing
       * to the workspace and answers with a cookie — and a note the workspace
       * chose to publish is exactly what the switch is about.
       */
      const sharedMethod = request.method === 'GET' || path.endsWith('/unlock');
      const onShared = shared !== null && sharedMethod && lan;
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
      if (!onFeed && !onShared && !onClip) {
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
     * A subscribed calendar (`F-OI-006`, `ADR-0037`): the page cannot read a feed
     * from another origin, and this service already exists for the things the
     * browser cannot do. It reads and answers; nothing is written.
     */
    if (request.method === 'POST' && url === '/calendar/feed') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'Body must be a JSON object.' });
        return;
      }
      const result = await handleCalendarFeed(body, {
        ...(overrides.fetchImpl === undefined ? {} : { fetchImpl: overrides.fetchImpl }),
      });
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * A link card (`F-OE-006` AC3, `ADR-0217`): the page cannot fetch another
     * origin, and the reader asked for this one — pressing the affordance in
     * their own note is the consent (`ADR-0036`). It reads one `<title>` and
     * writes nothing; like the feed route it is reachable from this machine
     * only, because the answer is about a request somebody here made.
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
     * The other direction: this service hands out a calendar somebody else can
     * subscribe to (`ADR-0037` §3). One address per source, generated from the
     * files on every request, and none of them exists until the user sets a
     * token — the address *is* the secret, so a wrong one is answered exactly
     * like a missing one.
     */
    /* A subscriber may append anything it likes; the path is what decides. */
    /* The guard above already cut the query off; this is the same path. */
    if (request.method === 'GET' && path === '/calendar/feeds') {
      sendJson(
        response,
        200,
        await publishState(config, request.headers?.host ?? '127.0.0.1'),
      );
      return;
    }

    /*
     * The switch itself, so a packaged application can turn publishing on
     * without anybody setting an environment variable (`ADR-0037` §4). What it
     * writes is `.orgdown/calendar.json` — the workspace's own copy of the
     * token, which the service reads on every request — and the answer is the
     * state that resulted, so the caller never has to guess whether it worked.
     */
    if (request.method === 'POST' && path === '/calendar/publish') {
      const body = await readJsonBody(request);
      if (body === null || typeof body.enabled !== 'boolean') {
        sendJson(response, 400, { error: 'enabled must be a boolean.' });
        return;
      }
      const workspace = config.defaultWorkingDirectory;
      if (workspace === null) {
        sendJson(response, 409, {
          error: '这个服务还不知道你的工作区在哪，所以没有地方记这个开关。设置 ORGDOWN_WORKSPACE 指向工作区目录。',
        });
        return;
      }

      const current = await readCalendarPublishFile(workspace);
      const rotate = body.rotate === true;
      /*
       * `lan` is only touched when the request says so: the switch is about who
       * may reach the feeds and the token is about whether they exist, and
       * turning publishing off must not quietly close the network too.
       */
      await writeCalendarPublishFile(workspace, {
        token: body.enabled
          ? rotate || current.token === null
            ? generatePublishToken()
            : current.token
          : null,
        lan: typeof body.lan === 'boolean' ? body.lan : current.lan,
      });
      sendJson(
        response,
        200,
        await publishState(config, request.headers?.host ?? '127.0.0.1'),
      );
      return;
    }

    /*
     * Publishing a note (`F-OI-004`). The switch lives in the workspace, the
     * tokens live beside it, and the routes that serve a published page are the
     * only ones the network may reach — the same discipline a calendar feed
     * follows (`ADR-0037`, `ADR-0050`).
     */
    /*
     * Plugins (`ADR-0003`). Installed plugins are folders in the workspace; what
     * is here is the list, and one way to run one. Loopback-only, like
     * `/agents/run`: what a plugin does with the machine is the user's business,
     * and no network should be able to start one.
     */
    if (request.method === 'GET' && path === '/plugins') {
      sendJson(response, 200, (await handlePluginList(config.defaultWorkingDirectory)).body);
      return;
    }

    if (request.method === 'POST' && path === '/plugins/run') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginRun(body, config.defaultWorkingDirectory, overrides.spawnImpl);
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * An event the application says happened (`ADR-0134`). The application
     * knows a capture landed because it wrote it; the host knows which plugins
     * asked to be woken by that. Nothing is written here: what comes back is a
     * proposal per plugin, and the caller applies it through its own writers
     * (`ADR-0036`).
     */
    if (request.method === 'POST' && path === '/plugins/trigger') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginTrigger(body, config.defaultWorkingDirectory, overrides.spawnImpl);
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * Reading a format the application does not (`ADR-0163`). The file came
     * from the user's own picker, which is why this route needs no permission:
     * nothing is read out of the workspace, and what comes back is a document
     * the application writes after showing the plan (`ADR-0075`).
     */
    if (request.method === 'POST' && path === '/plugins/import') {
      const body = await readJsonBody(request, MAX_IMPORT_BODY_BYTES);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginImport(body, config.defaultWorkingDirectory, overrides.spawnImpl);
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * Turning one on or off. The list is written beside the workspace, so the
     * answer travels with the notes — and the same loopback rule applies: a
     * decision about what may run is not one a network gets to make.
     */
    if (request.method === 'POST' && path === '/plugins/enable') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginSetEnabled(body, config.defaultWorkingDirectory);
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * A plugin's own settings (`F-DP-003` US3.4). The host stores the answer and
     * interprets nothing: what a key means is the plugin's business, and the
     * file lives beside the plugin so it travels with the workspace and a person
     * can read it (`ADR-0125` §5.2).
     */
    if (request.method === 'POST' && path === '/plugins/config') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginSetConfig(body, config.defaultWorkingDirectory);
      sendJson(response, result.status, result.body);
      return;
    }

    /*
     * Taking one off the list (`ADR-0125` §5.5). It forgets the name and says
     * where the program still is: an application that deletes folders out of a
     * folder somebody granted it is not one to point at your notes.
     */
    if (request.method === 'POST' && path === '/plugins/uninstall') {
      const body = await readJsonBody(request);
      if (body === null) {
        sendJson(response, 400, { error: 'body must be JSON.' });
        return;
      }
      const result = await handlePluginUninstall(body, config.defaultWorkingDirectory);
      sendJson(response, result.status, result.body);
      return;
    }

    if (request.method === 'GET' && path === '/share/links') {
      sendJson(response, 200, await shareState(config, request.headers?.host ?? '127.0.0.1'));
      return;
    }

    if (request.method === 'POST' && (path === '/share/publish' || path === '/share/revoke')) {
      const body = await readJsonBody(request);
      const slug = typeof body?.slug === 'string' ? body.slug.trim() : '';
      if (slug === '' || slug.includes('/') || slug.includes('..')) {
        sendJson(response, 400, { error: 'slug must be a note slug.' });
        return;
      }
      const workspace = config.defaultWorkingDirectory;
      if (workspace === null) {
        sendJson(response, 409, {
          error: '这个服务还不知道你的工作区在哪，所以没有地方记这个分享。设置 ORGDOWN_WORKSPACE 指向工作区目录。',
        });
        return;
      }

      if (path === '/share/publish') {
        // The address is kept; the promise attached to it is what may change
        // (`AC4`, `AC7`) — so the deadline is applied after the share exists.
        await publishNoteShare(workspace, slug);
        const days = body?.expiresInDays;
        const password = body?.password;
        await updateNoteShare(workspace, slug, {
          /*
           * Whether search engines may list it (`ADR-0066`). Off unless asked —
           * the address is the secret — and the request has to say `true` in so
           * many words.
           */
          ...(typeof body?.indexable === 'boolean' ? { indexable: body.indexable } : {}),
          ...(days === null || typeof days === 'number'
            ? {
                /*
                 * Days from now, read as arithmetic: `null` is 永久, `7` is a
                 * week, and `0` or a negative number is a deadline that has
                 * already come — which is what the number says, and what a test
                 * standing on either side of the date needs.
                 */
                expiresAt:
                  days === null || !Number.isFinite(days)
                    ? null
                    : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
              }
            : {}),
          /*
           * A password turns the address into half of the secret (`AC3`). An
           * empty one removes it, which is what the field being cleared means.
           */
          ...(typeof password === 'string' || password === null
            ? { passwordHash: password === null || password === '' ? null : hashPassword(password) }
            : {}),
        });
      } else {
        await revokeNoteShare(workspace, slug);
      }
      if (typeof body?.lan === 'boolean') {
        // The switch is one fact about the workspace (`ADR-0050`), so turning it
        // here changes what the calendar may reach too.
        await writeNetworkLan(workspace, body.lan);
      }
      sendJson(response, 200, await shareState(config, request.headers?.host ?? '127.0.0.1'));
      return;
    }

    const sharedAsset = /^\/share\/([^/]+)\/asset\/(.+)$/.exec(path ?? url);
    if (request.method === 'GET' && sharedAsset !== null) {
      sendShared(
        response,
        await readSharedAsset({
          workspace: config.defaultWorkingDirectory,
          token: sharedAsset[1] as string,
          path: decodeURIComponent(sharedAsset[2] as string),
          cookie: request.headers?.cookie,
        }),
      );
      return;
    }

    const sharedUnlock = /^\/share\/([^/]+)\/([^/]+)\/unlock$/.exec(path ?? url);
    if (request.method === 'POST' && sharedUnlock !== null) {
      /*
       * Two ways in, because there are two callers: the form posts a form (that
       * is what a browser does without a script), and anything scripted posts
       * JSON. Reading the content type is what keeps them from being one body
       * parsed wrongly.
       */
      const isJson = (request.headers?.['content-type'] ?? '').includes('application/json');
      const fields = isJson ? await readJsonBody(request) : await readFormBody(request);
      sendShared(
        response,
        await unlockSharedNote({
          workspace: config.defaultWorkingDirectory,
          token: sharedUnlock[1] as string,
          slug: decodeURIComponent(sharedUnlock[2] as string),
          password: typeof fields?.password === 'string' ? fields.password : '',
        }),
      );
      return;
    }

    const sharedPage = /^\/share\/([^/]+)\/([^/]+)$/.exec(path ?? url);
    if (request.method === 'GET' && sharedPage !== null) {
      sendShared(
        response,
        await renderSharedNote({
          workspace: config.defaultWorkingDirectory,
          token: sharedPage[1] as string,
          slug: decodeURIComponent(sharedPage[2] as string),
          cookie: request.headers?.cookie,
        }),
      );
      return;
    }

    const publishMatch = /^\/calendar\/([^/]+)\/([^/]+)\.ics$/.exec(path ?? url);
    if (request.method === 'GET' && publishMatch !== null) {
      const workspace = config.defaultWorkingDirectory;
      const result = await handleCalendarPublish(
        {
          token: publishMatch[1] as string,
          source: publishMatch[2] as string,
          ifNoneMatch: request.headers?.['if-none-match'] ?? null,
          /*
           * An unparsable date is not a reason to refuse: it is a subscriber
           * asking a question we cannot answer, and the answer to that is the
           * whole feed.
           */
          ifModifiedSince: parseHttpDate(request.headers?.['if-modified-since']),
        },
        { workspace, token: await resolvePublishToken(workspace, config.calendarToken) },
      );
      if (result.kind === 'calendar') {
        sendCalendar(response, result);
      } else {
        sendJson(response, result.status, result.body);
      }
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
        // Read per request, like the setting: enabling a plugin that can
        // transcribe takes effect on the next recording (`ADR-0185`).
        plugins: await listPlugins(workspace),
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
          if (engine.kind === 'plugin') {
            /*
             * The plugin is handed the path and answers with the text
             * (`ADR-0185`): the engine is a program on this machine either way,
             * and the application does not care which one — only that a
             * recording became words (`ADR-0028`'s stance about the file).
             */
            const run = await runPlugin({
              workspace,
              id: engine.plugin.id,
              trigger: 'transcribe',
              audio: { path, name: basename(path), absolute: file },
              timeoutMs: config.transcriberTimeoutMs,
            });
            if ('error' in run) {
              throw new Error(run.error);
            }
            return run.text;
          }
          const definition = engine.definition;
          return transcribeFile({
            command: findExecutable(definition.command) ?? definition.command,
            args: expandArgs(definition.args, file),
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
   * The bind address is decided once, here, because a socket cannot move while
   * it is listening: a workspace that has asked for its calendar to be reachable
   * over the network gets every interface, and everything else gets loopback
   * (`ADR-0037` §4). Which *routes* the network may then reach is decided per
   * request, and is one read-only feed.
   */
  const lan = await resolveCalendarLan(config.defaultWorkingDirectory, config.calendarLan);
  const bindHost = lan ? '0.0.0.0' : '127.0.0.1';
  const server = createApiServer(config, { bindHost });

  server.listen(config.port, bindHost, () => {
    const available = describeAgents(config.agents).filter((agent) => agent.available);
    // Names, never credentials — there are none to leak, which is the point.
    console.log(`OrgDown agent bridge listening on ${config.port}`);
    if (lan) {
      const address = preferredLanAddress();
      console.log(
        address === null
          ? 'Calendar feeds are open to the network, but this machine has no network address.'
          : `Calendar feeds are open to the network at http://${address}:${config.port}/calendar/<token>/…`,
      );
    }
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
