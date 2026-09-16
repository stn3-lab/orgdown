import { spawn as nodeSpawn } from 'node:child_process';
import { AgentError, type AgentDefinition, type AgentRequest, type AgentRunner } from './types.ts';

/** Default ceiling on one agent run. */
export const DEFAULT_AGENT_TIMEOUT_MS = 120_000;

/**
 * Bash's `MAX_ARG_STRLEN` refuses a single argument past 128 KB, and Windows
 * caps the whole command line at 32 KB. Kept below both, because the limit is
 * reached by the assembled line rather than by the prompt alone.
 */
const ARGV_BYTE_LIMIT = { win32: 30_000, posix: 100_000 } as const;

/** The slice of a child process we depend on, so tests can supply their own. */
export interface ChildLike {
  readonly stdout: NodeJS.ReadableStream | null;
  readonly stderr: NodeJS.ReadableStream | null;
  /** Standard input, which the prompt is written to when the agent wants it. */
  readonly stdin?: NodeJS.WritableStream | null;
  on(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown;
  on(event: 'close', listener: (code: number | null, signal: string | null) => void): unknown;
  kill(): boolean;
}

/** How a child process is started. */
export type SpawnLike = (
  command: string,
  args: readonly string[],
  options: {
    readonly cwd?: string;
    readonly env?: NodeJS.ProcessEnv;
    readonly stdio: readonly ['pipe', 'pipe', 'pipe'];
  },
) => ChildLike;

/** Options for {@link createCliAgentRunner}. */
export interface CliAgentRunnerOptions {
  readonly definition: AgentDefinition;
  /** Executable path, already resolved. Falls back to the command name. */
  readonly executable?: string;
  /** Spawn implementation; defaults to `node:child_process`. */
  readonly spawnImpl?: SpawnLike;
  /** Run timeout; defaults to {@link DEFAULT_AGENT_TIMEOUT_MS}. */
  readonly timeoutMs?: number;
  /** Platform whose command-line limit applies; injectable for tests. */
  readonly platform?: NodeJS.Platform;
}

/** Collects a stream into a string. */
const readStream = async (stream: NodeJS.ReadableStream | null): Promise<string> => {
  if (stream === null) {
    return '';
  }
  let text = '';
  for await (const chunk of stream) {
    text += typeof chunk === 'string' ? chunk : String(chunk);
  }
  return text;
};

/**
 * Whether the prompt travels on standard input.
 *
 * A `{prompt}` placeholder wins over the flag: it says exactly where the prompt
 * goes, which is also how a user switches an agent back to arguments without
 * touching OrgDown.
 *
 * @param definition - Agent definition.
 * @returns True when the prompt should be written to the child's input.
 */
const deliversPromptOnStdin = (definition: AgentDefinition): boolean =>
  definition.promptViaStdin === true && !definition.args.includes('{prompt}');

/**
 * Builds the argument list for one run.
 *
 * @param definition - Agent definition.
 * @param request - Prompt and working directory.
 * @param usesStdin - Whether the prompt is delivered separately.
 * @returns The arguments to spawn with.
 */
const buildArguments = (
  definition: AgentDefinition,
  request: AgentRequest,
  usesStdin: boolean,
): readonly string[] => {
  const args: string[] = [];

  for (const argument of definition.args) {
    if (argument === '{prompt}') {
      if (!usesStdin) {
        args.push(request.prompt);
      }
      continue;
    }

    if (argument === '{cwd}') {
      if (request.workingDirectory === undefined) {
        // A placeholder with nothing to say takes its flag with it, so an
        // agent that was never given a workspace is not handed an empty one.
        if (args.at(-1)?.startsWith('-') === true) {
          args.pop();
        }
        continue;
      }
      args.push(request.workingDirectory);
      continue;
    }

    args.push(argument);
  }

  return args;
};

/**
 * The size a prompt may reach when it is an argument.
 *
 * @param definition - Agent definition.
 * @param platform - Platform whose limit applies.
 * @returns The ceiling in UTF-8 bytes.
 */
const promptArgBudget = (definition: AgentDefinition, platform: NodeJS.Platform): number => {
  const platformLimit = platform === 'win32' ? ARGV_BYTE_LIMIT.win32 : ARGV_BYTE_LIMIT.posix;
  return Math.min(definition.maxPromptArgBytes ?? platformLimit, platformLimit);
};

/**
 * Creates a runner that executes a local agent CLI.
 *
 * The output is the agent's standard output. Nothing is interpreted: the point
 * of driving an agent is that it already knows how to do the work, and a bridge
 * that second-guessed its answer would be worse than the terminal.
 *
 * @param options - Agent definition, executable and limits.
 * @returns The runner.
 */
export const createCliAgentRunner = ({
  definition,
  executable,
  spawnImpl = nodeSpawn as unknown as SpawnLike,
  timeoutMs = DEFAULT_AGENT_TIMEOUT_MS,
  platform = process.platform,
}: CliAgentRunnerOptions): AgentRunner => ({
  id: definition.id,

  run: async (request: AgentRequest, signal?: AbortSignal) => {
    const usesStdin = deliversPromptOnStdin(definition);
    const args = buildArguments(definition, request, usesStdin);

    if (!usesStdin) {
      /*
       * Checked before the spawn, because the failure it prevents is an
       * `E2BIG`/`ENAMETOOLONG` thrown by the operating system halfway through
       * an argument list — a message that names neither the agent nor the
       * prompt that was too long.
       */
      const budget = promptArgBudget(definition, platform);
      const bytes = Buffer.byteLength(request.prompt, 'utf8');
      if (bytes > budget) {
        throw new AgentError(
          `${definition.label} takes the prompt as a command-line argument, and this one is ` +
            `${bytes} bytes — more than the ${budget} that fit. Shorten it, or choose an agent ` +
            'that reads prompts on standard input.',
          413,
        );
      }
    }

    const child = spawnImpl(executable ?? definition.command, args, {
      ...(request.workingDirectory === undefined ? {} : { cwd: request.workingDirectory }),
      ...(definition.env === undefined ? {} : { env: { ...process.env, ...definition.env } }),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (usesStdin) {
      child.stdin?.end(request.prompt);
    }

    let timer: NodeJS.Timeout | undefined;
    const cancel = () => child.kill();
    signal?.addEventListener('abort', cancel, { once: true });

    try {
      /*
       * Start draining immediately. Waiting for the process to exit before
       * reading would deadlock as soon as the output outgrows the pipe buffer.
       */
      const stdoutRead = readStream(child.stdout);
      const stderrRead = readStream(child.stderr);

      const closed = new Promise<[number | null, string | null]>((resolve, reject) => {
        child.on('error', (error) => reject(error));
        child.on('close', (exitCode, exitSignal) => resolve([exitCode, exitSignal]));
      });

      /*
       * Race the process against the clock. Waiting for `close` after a kill
       * would hang forever if the child ignores the signal — the timeout has to
       * end the request by itself.
       */
      const [code] = await Promise.race([
        closed,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            child.kill();
            reject(new AgentError(`${definition.label} did not finish in time.`, 504));
          }, timeoutMs);
        }),
      ]);

      const [stdout, stderr] = await Promise.all([stdoutRead, stderrRead]);

      if (code !== 0) {
        // The first line of stderr is the part a user can act on; the whole
        // thing is often a stack trace they cannot.
        const detail = stderr.trim().split('\n')[0] ?? '';
        throw new AgentError(
          detail === ''
            ? `${definition.label} exited with status ${code ?? 'unknown'}.`
            : `${definition.label} failed: ${detail}`,
          502,
        );
      }

      return stdout;
    } catch (cause) {
      if (cause instanceof AgentError) {
        throw cause;
      }
      const error = cause as NodeJS.ErrnoException;
      if (error.code === 'ENOENT') {
        throw new AgentError(
          definition.installUrl === undefined
            ? `${definition.label} is not installed.`
            : `${definition.label} is not installed. Install it from ${definition.installUrl}, or ` +
                `point ORGDOWN_AGENT_${definition.id.toUpperCase()}_COMMAND at one that is.`,
          503,
          { cause },
        );
      }
      throw new AgentError(`Could not run ${definition.label}.`, 502, { cause });
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      signal?.removeEventListener('abort', cancel);
    }
  },
});
