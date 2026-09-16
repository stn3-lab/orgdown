import { describe, expect, it, vi } from 'vitest';
import { AgentBridgeError, createAgentBridge, type FetchLike } from './agent-bridge';

/**
 * Builds a fetch stub returning one response.
 * @param response - Status and body to answer with.
 * @returns The stub.
 */
const fetchReturning = (response: { status: number; body: string }) => {
  const fetchImpl = vi.fn(async () => ({
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    text: async () => response.body,
  })) as unknown as FetchLike;
  return fetchImpl;
};

const callArgs = (fetchImpl: FetchLike) =>
  (fetchImpl as unknown as { mock: { calls: [string, { method: string; body: string }][] } }).mock
    .calls[0];

describe('list', () => {
  it('reports the agents the machine has', async () => {
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({
        agents: [{ id: 'codex', label: 'Codex CLI', available: true }],
        defaultAgent: 'codex',
      }),
    });

    const catalogue = await createAgentBridge('', fetchImpl).list();

    expect(catalogue.defaultAgent).toBe('codex');
    expect(catalogue.agents).toHaveLength(1);
  });

  it('survives a body it does not understand', async () => {
    const fetchImpl = fetchReturning({ status: 200, body: '{}' });

    await expect(createAgentBridge('', fetchImpl).list()).resolves.toEqual({
      agents: [],
      defaultAgent: '',
    });
  });
});

describe('run', () => {
  it('posts the prompt and returns the agent output', async () => {
    const fetchImpl = fetchReturning({ status: 200, body: JSON.stringify({ text: 'polished' }) });

    await expect(createAgentBridge('', fetchImpl).run({ prompt: 'tidy this' })).resolves.toEqual({
      text: 'polished',
      agent: '',
    });

    const [url, init] = callArgs(fetchImpl);
    expect(url).toBe('/agents/run');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ prompt: 'tidy this' });
  });

  it('names the agent when one was chosen', async () => {
    const fetchImpl = fetchReturning({ status: 200, body: JSON.stringify({ text: 'x' }) });

    await createAgentBridge('', fetchImpl).run({ prompt: 'p', agent: 'claude' });

    expect(JSON.parse(callArgs(fetchImpl)[1].body)).toEqual({ prompt: 'p', agent: 'claude' });
  });

  it('reports which agent answered, so the interface can say so', async () => {
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({ text: 'x', agent: 'codex' }),
    });

    await expect(createAgentBridge('', fetchImpl).run({ prompt: 'p' })).resolves.toEqual({
      text: 'x',
      agent: 'codex',
    });
  });

  it('passes the bridge explanation through, so the user learns what is missing', async () => {
    const fetchImpl = fetchReturning({
      status: 503,
      body: JSON.stringify({ error: 'No local agent configured for "codex".' }),
    });

    const error = await createAgentBridge('', fetchImpl)
      .run({ prompt: 'x' })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AgentBridgeError);
    expect((error as AgentBridgeError).status).toBe(503);
    expect((error as AgentBridgeError).message).toContain('No local agent configured');
  });

  it('explains an unreachable bridge rather than failing silently', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('connection refused');
    }) as unknown as FetchLike;

    const error = await createAgentBridge('', fetchImpl)
      .run({ prompt: 'x' })
      .catch((cause: unknown) => cause);

    expect((error as AgentBridgeError).status).toBe(0);
    expect((error as AgentBridgeError).message).toContain('桥接没有响应');
  });

  it('reports a response with no text', async () => {
    const fetchImpl = fetchReturning({ status: 200, body: JSON.stringify({ agent: 'codex' }) });

    await expect(createAgentBridge('', fetchImpl).run({ prompt: 'x' })).rejects.toThrow(
      'returned no text',
    );
  });
});
