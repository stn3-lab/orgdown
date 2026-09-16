import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultAgents, readAgentDefinitions } from './definitions.ts';

test('ships the agents whose invocation is settled', () => {
  assert.deepEqual(
    defaultAgents().map((agent) => agent.id),
    ['codex', 'claude', 'gemini', 'copilot', 'cursor-agent', 'opencode', 'qwen', 'aider'],
  );
});

test('keeps Codex out of the workspace-write sandbox only on Windows', () => {
  const sandbox = (platform: NodeJS.Platform) => {
    const args = defaultAgents(platform).find((agent) => agent.id === 'codex')?.args ?? [];
    return args[args.indexOf('--sandbox') + 1];
  };

  // Windows has no OS-level sandbox for Codex to fall back on, so
  // `workspace-write` there blocks the agent's own tools instead of
  // restricting them.
  assert.equal(sandbox('win32'), 'danger-full-access');
  assert.equal(sandbox('darwin'), 'workspace-write');
  assert.equal(sandbox('linux'), 'workspace-write');
});

test('never leaves a prompt on the command line without a size budget', () => {
  for (const agent of defaultAgents()) {
    const onArgv = agent.promptViaStdin !== true || agent.args.includes('{prompt}');
    if (!onArgv) {
      continue;
    }

    assert.notEqual(
      agent.maxPromptArgBytes,
      undefined,
      `${agent.id} carries the prompt on argv without declaring maxPromptArgBytes`,
    );
  }
});

test('delivers the prompt on stdin wherever the CLI allows it', () => {
  const onStdin = defaultAgents()
    .filter((agent) => agent.promptViaStdin === true && !agent.args.includes('{prompt}'))
    .map((agent) => agent.id);

  // Aider is the exception: `--message` reads `-` as a filename, so its prompt
  // has to be an argument.
  assert.deepEqual(onStdin, [
    'codex',
    'claude',
    'gemini',
    'copilot',
    'cursor-agent',
    'opencode',
    'qwen',
  ]);
});

test('names the workspace only for the agent that needs it named', () => {
  const withCwdPlaceholder = defaultAgents()
    .filter((agent) => agent.args.includes('{cwd}'))
    .map((agent) => agent.id);

  // Everything else inherits the directory it was started in.
  assert.deepEqual(withCwdPlaceholder, ['cursor-agent']);
});

test('carries the environment a CLI needs for a non-interactive run', () => {
  const gemini = defaultAgents().find((agent) => agent.id === 'gemini');

  assert.equal(gemini?.env?.GEMINI_CLI_TRUST_WORKSPACE, 'true');
});

test('detects an argv-compatible fork under its other name', () => {
  const claude = defaultAgents().find((agent) => agent.id === 'claude');

  assert.deepEqual(claude?.fallbackCommands, ['openclaude']);
});

test('lets a user correct the flags without patching OrgDown', () => {
  const agents = readAgentDefinitions({
    ORGDOWN_AGENT_CLAUDE_ARGS: '-p --output-format text {prompt}',
  });

  const claude = agents.find((agent) => agent.id === 'claude');
  assert.deepEqual(claude?.args, ['-p', '--output-format', 'text', '{prompt}']);
});

test('lets a user point at a different command', () => {
  const agents = readAgentDefinitions({ ORGDOWN_AGENT_CODEX_COMMAND: '/opt/bin/codex' });

  assert.equal(agents.find((agent) => agent.id === 'codex')?.command, '/opt/bin/codex');
});

test('drops an agent the user disabled', () => {
  const agents = readAgentDefinitions({ ORGDOWN_AGENT_CODEX_DISABLED: 'true' });

  assert.equal(agents.some((agent) => agent.id === 'codex'), false);
  assert.equal(agents.length, defaultAgents().length - 1);
});

test('accepts an agent we have never heard of', () => {
  const agents = readAgentDefinitions({
    ORGDOWN_AGENT_MYAGENT_COMMAND: 'my-agent',
    ORGDOWN_AGENT_MYAGENT_ARGS: 'ask {prompt}',
  });

  assert.deepEqual(agents.find((agent) => agent.id === 'myagent')?.args, ['ask', '{prompt}']);
});
