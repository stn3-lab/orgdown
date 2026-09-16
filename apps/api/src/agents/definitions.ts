import type { AgentDefinition } from './types.ts';

/**
 * Agents OrgDown knows how to run out of the box, in preference order.
 *
 * Only agents whose non-interactive invocation is settled are listed. Guessing
 * at a flag would produce a failure the user cannot see, in a process we
 * started for them.
 *
 * Every entry is data, not a code path: `command`, `args` and the rest are what
 * a user can rewrite from the environment when their CLI version differs.
 *
 * @param platform - Platform the definitions are for; only Codex's sandbox
 *   differs, because its Windows sandbox rejects the shell rather than
 *   restricting it.
 * @returns The definitions, most preferred first.
 */
export const defaultAgents = (platform: NodeJS.Platform = process.platform): readonly AgentDefinition[] => [
  {
    id: 'codex',
    label: 'Codex CLI',
    command: 'codex',
    /*
     * `codex exec` reads its instructions from standard input when no prompt
     * argument is given, which is where this prompt goes.
     *
     * `--skip-git-repo-check` because a folder of notes is usually not a
     * repository. The sandbox stays `workspace-write` on macOS (Seatbelt) and
     * Linux (Landlock), where it constrains writes to the workspace; on
     * Windows there is no OS-level enforcement to fall back on, so
     * `workspace-write` blocks the agent's own tools instead of limiting them.
     */
    args: [
      'exec',
      '--skip-git-repo-check',
      '--sandbox',
      platform === 'win32' ? 'danger-full-access' : 'workspace-write',
    ],
    promptViaStdin: true,
    installUrl: 'https://github.com/openai/codex',
  },
  {
    id: 'claude',
    label: 'Claude Code',
    command: 'claude',
    // `openclaude` is the argv-compatible single-binary fork; folding it in
    // means such a user needs no wrapper script.
    fallbackCommands: ['openclaude'],
    /*
     * `claude -p` with no positional prompt reads standard input.
     *
     * `acceptEdits` rather than `bypassPermissions`: OrgDown puts note text in
     * the prompt, and a note is content the agent did not write. Accepting
     * edits inside the workspace is enough for the work; unrestricted shell
     * execution would let a note talk the agent into anything.
     */
    args: ['-p', '--permission-mode', 'acceptEdits'],
    promptViaStdin: true,
    installUrl: 'https://docs.anthropic.com/en/docs/claude-code/setup',
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    command: 'gemini',
    /*
     * Headless mode when standard input is a pipe and `-p` is absent, so the
     * prompt never becomes an argument.
     *
     * `auto_edit` is the same bargain as Claude's `acceptEdits`: file edits
     * are approved, running commands stays out of reach. Workspace trust
     * travels in the environment because the flag for it comes and goes
     * between releases.
     */
    args: ['--approval-mode', 'auto_edit'],
    promptViaStdin: true,
    env: { GEMINI_CLI_TRUST_WORKSPACE: 'true' },
    installUrl: 'https://github.com/google-gemini/gemini-cli',
  },
  {
    id: 'copilot',
    label: 'GitHub Copilot CLI',
    command: 'copilot',
    /*
     * A piped prompt is read when `-p` is left out.
     *
     * `--allow-all-tools` is what makes a non-interactive run possible at all:
     * without it the CLI waits for an approval no browser can give, once per
     * tool call. Override the arguments if you would rather hand Copilot a
     * narrower set.
     */
    args: ['--allow-all-tools'],
    promptViaStdin: true,
    installUrl: 'https://github.com/github/copilot-cli',
  },
  {
    id: 'cursor-agent',
    label: 'Cursor Agent',
    command: 'cursor-agent',
    /*
     * Cursor does not take a bare `-` as "read standard input" — it would read
     * the dash as the prompt. The pipe is the delivery mechanism, and the
     * workspace is named because Cursor works on workspaces rather than a
     * directory it was started in.
     */
    args: ['--print', '--force', '--trust', '--workspace', '{cwd}'],
    promptViaStdin: true,
    installUrl: 'https://cursor.com/docs/cli/overview',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    command: 'opencode',
    fallbackCommands: ['opencode-cli'],
    // `opencode run` reads the prompt from standard input; a literal `-` would
    // be parsed as the message.
    args: ['run'],
    promptViaStdin: true,
    installUrl: 'https://opencode.ai/docs',
  },
  {
    id: 'qwen',
    label: 'Qwen Code',
    command: 'qwen',
    /*
     * A Gemini CLI fork, so it shares the headless shape. It keeps `--yolo`
     * rather than the narrower `auto_edit` because that is the invocation this
     * adapter was written against; `ORGDOWN_AGENT_QWEN_ARGS` narrows it where
     * the installed build understands the same approval modes as Gemini.
     */
    args: ['--yolo'],
    promptViaStdin: true,
    installUrl: 'https://github.com/QwenLM/qwen-code',
  },
  {
    id: 'aider',
    label: 'Aider',
    command: 'aider',
    /*
     * The one agent that cannot take the prompt on standard input: `--message`
     * and `--message-file` both read `-` as a filename. It goes on the command
     * line, which is why this definition declares a byte budget.
     *
     * The suppression flags are what keep it runnable without a terminal: no
     * per-action confirmation, no ANSI to parse, nothing for git to do in a
     * notes folder, and no compatibility banner in front of the answer.
     */
    args: [
      '--yes-always',
      '--no-pretty',
      '--no-git',
      '--no-auto-commits',
      '--no-suggest-shell-commands',
      '--no-show-model-warnings',
      '--message',
      '{prompt}',
    ],
    maxPromptArgBytes: 30_000,
    installUrl: 'https://aider.chat/docs/install.html',
  },
];

/** Definitions for the platform this process runs on. */
export const DEFAULT_AGENTS: readonly AgentDefinition[] = defaultAgents();

/**
 * Applies environment overrides to the defaults.
 *
 * A user whose CLI needs different flags can say so without patching OrgDown:
 * `ORGDOWN_AGENT_CLAUDE_ARGS="-p {prompt}"` or
 * `ORGDOWN_AGENT_MYAGENT_COMMAND=my-agent`.
 *
 * @param env - Environment to read.
 * @param platform - Platform to build the defaults for.
 * @returns The effective definitions.
 */
export const readAgentDefinitions = (
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): readonly AgentDefinition[] => {
  const extraCommands = Object.entries(env)
    .filter(([key]) => /^ORGDOWN_AGENT_[A-Z0-9_]+_COMMAND$/.test(key))
    .map(([key, value]): AgentDefinition => {
      const id = key.replace(/^ORGDOWN_AGENT_/, '').replace(/_COMMAND$/, '').toLowerCase();
      return {
        id,
        label: id,
        command: value ?? id,
        args: splitArgs(env[`ORGDOWN_AGENT_${id.toUpperCase()}_ARGS`]) ?? ['{prompt}'],
      };
    });

  const known = defaultAgents(platform).filter(
    (agent) => env[`ORGDOWN_AGENT_${agent.id.toUpperCase()}_DISABLED`] !== 'true',
  ).map((agent): AgentDefinition => {
    const prefix = `ORGDOWN_AGENT_${agent.id.toUpperCase()}`;
    return {
      ...agent,
      command: env[`${prefix}_COMMAND`] ?? agent.command,
      args: splitArgs(env[`${prefix}_ARGS`]) ?? agent.args,
    };
  });

  // A definition named for an existing agent replaces it, so an override can
  // also remove a default simply by disabling it.
  const overridden = new Set(known.map((agent) => agent.id));
  return [...known, ...extraCommands.filter((agent) => !overridden.has(agent.id))];
};

/**
 * Splits an argument template.
 * @param value - Space-separated template, or undefined.
 * @returns The arguments, or `null` when there is nothing to split.
 */
const splitArgs = (value: string | undefined): readonly string[] | null => {
  if (value === undefined || value.trim() === '') {
    return null;
  }
  return value.trim().split(/\s+/);
};
