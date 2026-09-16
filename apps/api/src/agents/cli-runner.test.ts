import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCliAgentRunner, type ChildLike, type SpawnLike } from './cli-runner.ts';
import { AgentError, type AgentDefinition } from './types.ts';

/** A child process that finishes immediately with the given result. */
interface FakeChildResult {
  readonly code?: number | null;
  readonly stdout?: string;
  readonly stderr?: string;
  readonly error?: NodeJS.ErrnoException;
  /** Never emit `close`, to exercise the timeout path. */
  readonly hangs?: boolean;
}

/**
 * Builds a spawn implementation that returns a scripted child.
 * @param result - What the child should do.
 * @returns The spawn and the calls it recorded.
 */
const spawnReturning = (result: FakeChildResult = {}) => {
  const calls: { command: string; args: readonly string[] }[] = [];

  const spawnImpl: SpawnLike = (command, args) => {
    calls.push({ command, args });
    const child = new EventEmitter() as EventEmitter & ChildLike;
    Object.assign(child, {
      stdout: Readable.from(result.stdout === undefined ? [] : [result.stdout]),
      stderr: Readable.from(result.stderr === undefined ? [] : [result.stderr]),
      stdin: { end: () => undefined },
      kill: () => true,
    });

    if (result.hangs !== true) {
      setImmediate(() => {
        if (result.error !== undefined) {
          child.emit('error', result.error);
        } else {
          child.emit('close', result.code ?? 0, null);
        }
      });
    }
    return child;
  };

  return { spawnImpl, calls };
};

const definition: AgentDefinition = {
  id: 'fake',
  label: 'Fake Agent',
  command: 'fake',
  args: ['run', '{prompt}'],
};

test('passes the prompt as an argument and returns standard output', async () => {
  const { spawnImpl, calls } = spawnReturning({ stdout: 'the answer' });
  const runner = createCliAgentRunner({ definition, spawnImpl });

  const output = await runner.run({ prompt: 'do something' });

  assert.equal(output, 'the answer');
  assert.deepEqual(calls[0], { command: 'fake', args: ['run', 'do something'] });
});

test('uses the resolved executable when one was found', async () => {
  const { spawnImpl, calls } = spawnReturning({});
  const runner = createCliAgentRunner({
    definition,
    executable: '/usr/local/bin/fake',
    spawnImpl,
  });

  await runner.run({ prompt: 'x' });

  assert.equal(calls[0].command, '/usr/local/bin/fake');
});

test('passes the working directory through', async () => {
  const seen: (string | undefined)[] = [];
  const spawnImpl: SpawnLike = (_command, _args, options) => {
    seen.push(options.cwd);
    const child = new EventEmitter() as EventEmitter & ChildLike;
    Object.assign(child, {
      stdout: null,
      stderr: null,
      stdin: { end: () => undefined },
      kill: () => true,
    });
    setImmediate(() => child.emit('close', 0, null));
    return child;
  };

  await createCliAgentRunner({ definition, spawnImpl }).run({
    prompt: 'x',
    workingDirectory: '/workspace',
  });

  assert.deepEqual(seen, ['/workspace']);
});

test('sends the prompt on stdin when the agent prefers it', async () => {
  const written: string[] = [];
  const { spawnImpl, calls } = spawnReturning({});
  const original: SpawnLike = spawnImpl;
  const stdinSpawn: SpawnLike = (command, args, options) => {
    const child = original(command, args, options);
    // Capture what the runner writes to the child's input.
    Object.assign(child as unknown as Record<string, unknown>, {
      stdin: { end: (text: string) => written.push(text) },
    });
    return child;
  };

  await createCliAgentRunner({
    definition: { ...definition, args: ['run'], promptViaStdin: true },
    spawnImpl: stdinSpawn,
  }).run({ prompt: 'private note' });

  // Arguments are visible to anything that can list processes.
  assert.deepEqual(written, ['private note']);
  assert.deepEqual(calls[0].args, ['run']);
});

test('reports a non-zero exit with the first line of standard error', async () => {
  const { spawnImpl } = spawnReturning({ code: 2, stderr: 'not logged in\ndetails' });
  const error = await createCliAgentRunner({ definition, spawnImpl })
    .run({ prompt: 'x' })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 502);
  assert.match(error.message, /not logged in/);
  assert.doesNotMatch(error.message, /details/);
});

test('reports a missing executable as unavailable, not as a crash', async () => {
  const missing = Object.assign(new Error('spawn fake ENOENT'), { code: 'ENOENT' });
  const { spawnImpl } = spawnReturning({ error: missing });

  const error = await createCliAgentRunner({ definition, spawnImpl })
    .run({ prompt: 'x' })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 503);
});

test('says where to get an agent that is not installed', async () => {
  const missing = Object.assign(new Error('spawn fake ENOENT'), { code: 'ENOENT' });
  const { spawnImpl } = spawnReturning({ error: missing });

  const error = await createCliAgentRunner({
    definition: { ...definition, installUrl: 'https://example.test/install' },
    spawnImpl,
  })
    .run({ prompt: 'x' })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.match(error.message, /https:\/\/example\.test\/install/);
  assert.match(error.message, /ORGDOWN_AGENT_FAKE_COMMAND/);
});

test('refuses a prompt that no longer fits on the command line', async () => {
  const { spawnImpl, calls } = spawnReturning({});
  const error = await createCliAgentRunner({
    definition: { ...definition, maxPromptArgBytes: 10 },
    spawnImpl,
  })
    .run({ prompt: 'x'.repeat(50) })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 413);
  assert.match(error.message, /50 bytes/);
  // Nothing was started, so nothing is left running to explain the failure.
  assert.deepEqual(calls, []);
});

test('measures the command-line budget in bytes, not characters', async () => {
  const { spawnImpl } = spawnReturning({});
  // Ten CJK characters are thirty bytes, so a ten-byte ceiling is exceeded
  // even though the string is exactly ten characters long.
  const error = await createCliAgentRunner({
    definition: { ...definition, maxPromptArgBytes: 10 },
    spawnImpl,
  })
    .run({ prompt: '笔记记录内容整理归纳总结要点' })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 413);
});

test('applies the tighter Windows command-line limit', async () => {
  const { spawnImpl } = spawnReturning({});
  const error = await createCliAgentRunner({ definition, spawnImpl, platform: 'win32' })
    .run({ prompt: 'x'.repeat(30_001) })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 413);
});

test('does not budget a prompt the agent reads on standard input', async () => {
  const { spawnImpl } = spawnReturning({});

  const output = await createCliAgentRunner({
    definition: { ...definition, args: ['run'], promptViaStdin: true },
    spawnImpl,
    platform: 'win32',
  }).run({ prompt: 'x'.repeat(200_000) });

  assert.equal(output, '');
});

test('takes a placeholder over the stdin flag, so arguments can be corrected', async () => {
  const written: string[] = [];
  const { spawnImpl, calls } = spawnReturning({});
  const original: SpawnLike = spawnImpl;
  const stdinSpawn: SpawnLike = (command, args, options) => {
    const child = original(command, args, options);
    Object.assign(child as unknown as Record<string, unknown>, {
      stdin: { end: (text: string) => written.push(text) },
    });
    return child;
  };

  /*
   * A definition that says where the prompt goes is taken at its word: this is
   * also how `ORGDOWN_AGENT_<ID>_ARGS` switches an agent back to arguments.
   */
  await createCliAgentRunner({
    definition: { ...definition, promptViaStdin: true, args: ['run', '{prompt}'] },
    spawnImpl: stdinSpawn,
  }).run({ prompt: 'private note' });

  assert.deepEqual(written, []);
  assert.deepEqual(calls[0]?.args, ['run', 'private note']);
});

test('passes the environment an adapter fixes for itself', async () => {
  const seen: (NodeJS.ProcessEnv | undefined)[] = [];
  const spawnImpl: SpawnLike = (_command, _args, options) => {
    seen.push(options.env);
    const child = new EventEmitter() as EventEmitter & ChildLike;
    Object.assign(child, {
      stdout: null,
      stderr: null,
      kill: () => true,
    });
    setImmediate(() => child.emit('close', 0, null));
    return child;
  };

  await createCliAgentRunner({
    definition: { ...definition, env: { FAKE_TRUST_WORKSPACE: 'true' } },
    spawnImpl,
  }).run({ prompt: 'x' });

  assert.equal(seen[0]?.FAKE_TRUST_WORKSPACE, 'true');
  // The adapter adds to the environment rather than replacing it.
  assert.equal(seen[0]?.PATH, process.env.PATH);
});

test('names the workspace for an agent that does not inherit it', async () => {
  const { spawnImpl, calls } = spawnReturning({});
  const workspaceDefinition: AgentDefinition = {
    ...definition,
    args: ['--print', '--workspace', '{cwd}'],
  };

  await createCliAgentRunner({ definition: workspaceDefinition, spawnImpl }).run({
    prompt: 'x',
    workingDirectory: '/workspace',
  });

  assert.deepEqual(calls[0]?.args, ['--print', '--workspace', '/workspace']);
});

test('drops the workspace flag when there is no workspace to name', async () => {
  const { spawnImpl, calls } = spawnReturning({});
  const workspaceDefinition: AgentDefinition = {
    ...definition,
    args: ['--print', '--workspace', '{cwd}'],
  };

  await createCliAgentRunner({ definition: workspaceDefinition, spawnImpl }).run({ prompt: 'x' });

  // An empty `--workspace` would be a different instruction from none at all.
  assert.deepEqual(calls[0]?.args, ['--print']);
});

test('ends a request that runs too long, even if the child ignores the kill', async () => {
  const { spawnImpl } = spawnReturning({ hangs: true });
  const error = await createCliAgentRunner({ definition, spawnImpl, timeoutMs: 10 })
    .run({ prompt: 'x' })
    .catch((cause: unknown) => cause);

  assert.ok(error instanceof AgentError);
  assert.equal(error.status, 504);
});
