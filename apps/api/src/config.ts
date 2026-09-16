import type { AgentDefinition } from './agents/types.ts';
import { readAgentDefinitions } from './agents/definitions.ts';
import { DEFAULT_AGENT_TIMEOUT_MS } from './agents/cli-runner.ts';
import {
  readTranscriber,
  type TranscriberDefinition,
} from './transcribe/transcriber.ts';

/**
 * Ceiling on one transcription, in milliseconds.
 *
 * Ten minutes, and deliberately not the agent's two: transcribing a recording
 * takes as long as it takes, and a limit borrowed from a different job would
 * kill ordinary work.
 */
export const DEFAULT_TRANSCRIBER_TIMEOUT_MS = 600_000;

/** Server configuration, assembled once at startup. */
export interface ApiConfig {
  readonly port: number;
  /** Agents OrgDown knows how to run. */
  readonly agents: readonly AgentDefinition[];
  /** Agent used when a request does not name one. */
  readonly defaultAgent: string;
  /**
   * Directory a run starts in when the request does not name one.
   *
   * Unset by default: an agent is only given file access once the user says
   * where the workspace is (`ORGDOWN_WORKSPACE`), because that access is the
   * user's to grant, not ours to assume.
   */
  readonly defaultWorkingDirectory: string | null;
  /** Ceiling on one agent run, in milliseconds. */
  readonly timeoutMs: number;
  /**
   * Speech-to-text program, or `null` when the user has not named one.
   *
   * Nothing is configured by default: OrgDown does not ship a model, and
   * guessing at a program's name and flags would fail where the user cannot see
   * it (`F-CI-005`, `ADR-0012` §6).
   */
  readonly transcriber: TranscriberDefinition | null;
  /** Ceiling on one transcription, in milliseconds. */
  readonly transcriberTimeoutMs: number;
  /**
   * Built web application to serve, or `null` to serve only the agent API.
   *
   * The desktop shell sets this so the window can open the app from the same
   * origin as the bridge (`ORGDOWN_WEB_ROOT`). A development bridge leaves it
   * unset: Vite serves the app and proxies `/agents` here instead.
   */
  readonly webRoot: string | null;
  /**
   * Token that makes a published calendar address unguessable, or `null`.
   *
   * `null` means publishing is **off**, which is where it starts: a feed is an
   * address anyone who has it can read, and handing one out is something the
   * user decides (`ADR-0037` §4). Setting it turns the feeds on; the token is
   * part of every address, and rotating it is how a leaked address is revoked.
   */
  readonly calendarToken: string | null;
  /**
   * Whether the feeds may be reached over the network, or `null` to ask the
   * workspace.
   *
   * `null` is the normal answer: the switch lives in `.orgdown/calendar.json`
   * beside the workspace, where the application can turn it on, and the
   * environment is only an override for a service somebody runs by hand. It is
   * read at startup for the **bind address** and per request for the request
   * guard, since a socket cannot move while it is listening (`ADR-0037` §4).
   */
  readonly calendarLan: boolean | null;
}

/**
 * Builds configuration from the environment.
 *
 * There is no credential here, and that is the point: the agents this service
 * drives are already installed and already signed in, so OrgDown never holds a
 * key and never pays for a second subscription.
 *
 * @param env - Environment to read; defaults to `process.env`.
 * @returns The configuration.
 */
export const readConfig = (env: NodeJS.ProcessEnv = process.env): ApiConfig => {
  const agents = readAgentDefinitions(env);
  const port = Number.parseInt(env.PORT ?? '', 10);
  const timeout = Number.parseInt(env.ORGDOWN_AGENT_TIMEOUT_MS ?? '', 10);
  const transcriberTimeout = Number.parseInt(env.ORGDOWN_TRANSCRIBER_TIMEOUT_MS ?? '', 10);
  const webRoot = env.ORGDOWN_WEB_ROOT?.trim();
  const calendarToken = env.ORGDOWN_CALENDAR_TOKEN?.trim();
  const calendarLan = env.ORGDOWN_CALENDAR_LAN?.trim();

  return {
    port: Number.isNaN(port) ? 3000 : port,
    agents,
    defaultAgent: env.ORGDOWN_DEFAULT_AGENT?.trim() || (agents[0]?.id ?? 'codex'),
    defaultWorkingDirectory: env.ORGDOWN_WORKSPACE?.trim() || null,
    timeoutMs: Number.isNaN(timeout) ? DEFAULT_AGENT_TIMEOUT_MS : timeout,
    transcriber: readTranscriber(env),
    transcriberTimeoutMs: Number.isNaN(transcriberTimeout)
      ? DEFAULT_TRANSCRIBER_TIMEOUT_MS
      : transcriberTimeout,
    webRoot: webRoot === undefined || webRoot === '' ? null : webRoot,
    calendarToken: calendarToken === undefined || calendarToken === '' ? null : calendarToken,
    calendarLan:
      calendarLan === undefined || calendarLan === ''
        ? null
        : ['1', 'true', 'yes', 'on'].includes(calendarLan.toLowerCase()),
  };
};
