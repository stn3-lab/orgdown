/**
 * The local agent seam.
 *
 * OrgDown does not talk to models. It drives the agents the user already
 * installed and signed in to — Codex, Claude Code and whatever comes next — so
 * there is no credential to hold, no second bill to pay, and the work happens
 * with the tools and context those agents already have.
 */

/** A local agent program OrgDown knows how to run. */
export interface AgentDefinition {
  /** Stable identifier, e.g. `codex`. */
  readonly id: string;
  /** Name shown to the user. */
  readonly label: string;
  /** Executable looked up on `PATH`. */
  readonly command: string;
  /**
   * Arguments, where `{prompt}` and `{cwd}` are replaced at run time.
   *
   * Configurable rather than hard-coded because each CLI spells non-interactive
   * execution differently, and a wrong guess would fail silently in the user's
   * terminal instead of in ours.
   *
   * `{prompt}` carries the prompt for agents that cannot read it from standard
   * input. `{cwd}` carries the working directory for agents that take one as a
   * flag instead of inheriting the directory they were started in; when there
   * is no working directory, that placeholder and the flag before it are
   * dropped together.
   */
  readonly args: readonly string[];
  /**
   * Send the prompt on standard input instead of as an argument.
   *
   * Preferred wherever a CLI supports it: an argument is visible to anything
   * that can list processes, and a note is private. Arguments also have a
   * length limit that fails from inside a process the user cannot see.
   *
   * A `{prompt}` placeholder in {@link args} overrides this: a definition that
   * says where the prompt goes means it, and that is how a user switches an
   * agent back to arguments with `ORGDOWN_AGENT_<ID>_ARGS`.
   */
  readonly promptViaStdin?: boolean;
  /**
   * Alternate executable names, tried when {@link command} is not on `PATH`.
   *
   * Forks that ship an argv-compatible CLI under a different name, so a user
   * with a single-binary install is detected without writing a wrapper script.
   */
  readonly fallbackCommands?: readonly string[];
  /**
   * Environment fixed by the adapter, merged over the process's own.
   *
   * Used for CLIs whose non-interactive mode is switched on by an environment
   * variable rather than a flag that survives across versions.
   */
  readonly env?: Readonly<Record<string, string>>;
  /**
   * Byte ceiling for a prompt delivered as an argument.
   *
   * Only meaningful when {@link promptViaStdin} is not set: command lines have
   * a hard length limit (`MAX_ARG_STRLEN` on Linux, `CreateProcess` on
   * Windows), and exceeding it fails as an unexplained spawn error. Declaring
   * the budget turns that into a message the user can act on.
   */
  readonly maxPromptArgBytes?: number;
  /** Where to get the agent, shown when it is not installed. */
  readonly installUrl?: string;
}

/** What a caller asks an agent to do. */
export interface AgentRequest {
  /** The prompt. */
  readonly prompt: string;
  /** Directory the agent should work in. */
  readonly workingDirectory?: string;
}

/** Something that can run a prompt through a local agent. */
export interface AgentRunner {
  readonly id: string;
  /**
   * Runs a prompt.
   * @param request - Prompt and working directory.
   * @param signal - Cancellation signal.
   * @returns The agent's output.
   */
  run(request: AgentRequest, signal?: AbortSignal): Promise<string>;
}

/** Raised when an agent cannot fulfil a request. */
export class AgentError extends Error {
  /**
   * Suggested HTTP status for the caller.
   *
   * Declared as a field rather than a parameter property because the base
   * config forbids non-erasable TypeScript syntax, and because Node has to be
   * able to run this file without a build step.
   */
  readonly status: number;

  /**
   * @param message - What went wrong, safe to show a user.
   * @param status - Suggested HTTP status for the caller.
   * @param options - Standard error options, used to retain the cause.
   */
  constructor(message: string, status: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AgentError';
    this.status = status;
  }
}
