import { resolveAgentExecutable } from './detect.ts';
import { AgentError, type AgentDefinition, type AgentRunner } from './types.ts';
import type { HandlerResult } from '../http.ts';

/** Largest prompt we accept, so a client cannot post a whole library. */
const MAX_PROMPT_CHARACTERS = 20_000;

/** An agent as reported to the client. */
export interface AgentSummary {
  readonly id: string;
  readonly label: string;
  /** Whether the executable is present on this machine. */
  readonly available: boolean;
}

/**
 * Reports which agents this machine has.
 *
 * Availability is answered from `PATH`, not from configuration, because only
 * the user's machine knows what they have installed — and the answer is useful
 * before anything is run.
 *
 * @param definitions - Configured agents.
 * @param pathValue - `PATH` to search; defaults to the process's.
 * @returns One summary per configured agent.
 */
export const describeAgents = (
  definitions: readonly AgentDefinition[],
  pathValue?: string,
): readonly AgentSummary[] =>
  definitions.map((definition) => ({
    id: definition.id,
    label: definition.label,
    available: resolveAgentExecutable(definition, pathValue) !== null,
  }));

/** Body accepted by the run endpoint. */
export interface AgentRunBody {
  readonly agent?: unknown;
  readonly prompt?: unknown;
  readonly workingDirectory?: unknown;
}

/** What the run endpoint needs to know. */
export interface AgentRunContext {
  readonly runners: ReadonlyMap<string, AgentRunner>;
  readonly defaultAgent: string;
  /**
   * Working directory used when the request does not name one, or `null`.
   *
   * The client cannot supply this on its own: a browser has no path for the
   * folder it is reading, so the answer has to come from the user's
   * configuration (`ORGDOWN_WORKSPACE`).
   */
  readonly defaultWorkingDirectory?: string | null;
}

/**
 * Validates a run request.
 * @param body - Parsed request body.
 * @returns A message describing the problem, or `null` when it is usable.
 */
const describeBodyProblem = (body: AgentRunBody): string | null => {
  if (typeof body.prompt !== 'string' || body.prompt.trim() === '') {
    return 'prompt must be a non-empty string.';
  }
  if (body.prompt.length > MAX_PROMPT_CHARACTERS) {
    return `prompt must be at most ${MAX_PROMPT_CHARACTERS} characters.`;
  }
  if (body.agent !== undefined && typeof body.agent !== 'string') {
    return 'agent must be a string when present.';
  }
  if (body.workingDirectory !== undefined && typeof body.workingDirectory !== 'string') {
    return 'workingDirectory must be a string when present.';
  }
  return null;
};

/**
 * Runs a prompt through a local agent.
 * @param body - Parsed request body.
 * @param context - Available runners.
 * @returns Status and body to send.
 */
export const handleAgentRun = async (
  body: AgentRunBody,
  context: AgentRunContext,
): Promise<HandlerResult> => {
  const problem = describeBodyProblem(body);
  if (problem !== null) {
    return { status: 400, body: { error: problem } };
  }

  const requested =
    typeof body.agent === 'string' && body.agent !== '' ? body.agent : context.defaultAgent;
  const runner = context.runners.get(requested);

  if (runner === undefined) {
    return {
      status: 503,
      body: {
        error: `No local agent configured for "${requested}".`,
        configured: [...context.runners.keys()],
      },
    };
  }

  try {
    const workingDirectory =
      typeof body.workingDirectory === 'string' && body.workingDirectory !== ''
        ? body.workingDirectory
        : (context.defaultWorkingDirectory ?? undefined);
    const text = await runner.run({
      prompt: body.prompt as string,
      ...(workingDirectory === undefined ? {} : { workingDirectory }),
    });
    return { status: 200, body: { text, agent: runner.id } };
  } catch (cause) {
    if (cause instanceof AgentError) {
      return { status: cause.status, body: { error: cause.message } };
    }
    return { status: 500, body: { error: 'The agent failed unexpectedly.' } };
  }
};
