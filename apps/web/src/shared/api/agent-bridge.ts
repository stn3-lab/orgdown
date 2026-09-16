/**
 * Client for the local agent bridge (`ADR-0008`).
 *
 * The bridge is a process on the user's machine, not a service we operate, so
 * this client is deliberately thin: it sends a prompt and returns what came
 * back. Errors carry the bridge's own explanation, because it knows things the
 * browser cannot — for instance that no agent is installed.
 */

/** The parts of `fetch` this client uses. */
export type FetchLike = (
  url: string,
  init: {
    readonly method: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: string;
  },
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}>;

/** An agent the bridge knows about. */
export interface AgentInfo {
  readonly id: string;
  readonly label: string;
  /** Whether the executable is present on this machine. */
  readonly available: boolean;
}

/** What the bridge reports about itself. */
export interface AgentCatalogue {
  readonly agents: readonly AgentInfo[];
  readonly defaultAgent: string;
}

/** A prompt to run. */
export interface AgentRunRequest {
  readonly prompt: string;
  /** Agent to use; the bridge's default when omitted. */
  readonly agent?: string;
}

/** What an agent answered, and which one it was. */
export interface AgentAnswer {
  /** The agent's output, verbatim. */
  readonly text: string;
  /** Id of the agent that produced it, or `''` when the bridge did not say. */
  readonly agent: string;
}

/** The bridge, as the application sees it. */
export interface AgentBridge {
  /**
   * Asks which agents this machine has.
   * @returns The catalogue.
   */
  list(): Promise<AgentCatalogue>;
  /**
   * Runs a prompt.
   * @param request - Prompt and optional agent.
   * @returns The output and the agent that produced it.
   */
  run(request: AgentRunRequest): Promise<AgentAnswer>;
}

/** Raised when the bridge cannot fulfil a request. */
export class AgentBridgeError extends Error {
  /** HTTP status the bridge answered with, or `0` for a transport failure. */
  readonly status: number;

  /**
   * @param message - Explanation, safe to show a user.
   * @param status - HTTP status, or `0` when the bridge was unreachable.
   */
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AgentBridgeError';
    this.status = status;
  }
}

/** A body the bridge answered with, or `null` when it was not JSON. */
/**
 * What the user is told when the bridge does not answer.
 *
 * It names the thing to do rather than the thing that failed: the bridge is a
 * local process the user starts, and "could not reach it" without the command is
 * a dead end (`ADR-0008` — the intelligence runs locally, so the local part is
 * the part that has to be running).
 */
const BRIDGE_UNAVAILABLE =
  '本地 agent 桥接没有响应：用 `pnpm --filter @orgdown/api dev` 启动它，或先在设置里看看有没有可用的 agent。';

const parseBody = (text: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/**
 * Creates the client.
 * @param baseUrl - Origin of the bridge; empty means same-origin (the dev proxy).
 * @param fetchImpl - Fetch implementation, injectable for tests.
 * @returns The client.
 */
export const createAgentBridge = (
  baseUrl: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): AgentBridge => {
  const request = async (path: string, init?: { method: string; body: unknown }) => {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: init?.method ?? 'GET',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(init?.body ?? {}),
      });
    } catch {
      throw new AgentBridgeError(BRIDGE_UNAVAILABLE, 0);
    }

    const text = await response.text();
    const body = parseBody(text);
    if (!response.ok) {
      /*
       * A refusal the bridge itself explained is worth showing as it is — it
       * knows whether no agent is installed, whether the prompt was too long,
       * whether a program is missing. A refusal it did not explain is almost
       * always the bridge not being there at all: in development the page talks
       * to it through the dev server's proxy, and a proxy that cannot connect
       * answers 500 with an empty body, which used to reach the user as
       * "The bridge answered 500." and nothing to do about it.
       */
      const message =
        typeof body?.error === 'string'
          ? body.error
          : `${BRIDGE_UNAVAILABLE}（这一次它返回了 ${response.status}，没有说明原因。）`;
      throw new AgentBridgeError(message, response.status);
    }
    return body;
  };

  return {
    list: async () => {
      const body = await request('/agents');
      const agents = Array.isArray(body?.agents) ? (body.agents as AgentInfo[]) : [];
      return {
        agents,
        defaultAgent: typeof body?.defaultAgent === 'string' ? body.defaultAgent : '',
      };
    },

    run: async ({ prompt, agent }) => {
      const body = await request('/agents/run', {
        method: 'POST',
        body: agent === undefined ? { prompt } : { prompt, agent },
      });
      const text = body?.text;
      if (typeof text !== 'string') {
        throw new AgentBridgeError('The bridge returned no text.', 502);
      }
      /*
       * `F-IA-007` asks the interface to name the model in play. With ADR-0008
       * that is the local agent, and the bridge is the only part that knows
       * which one actually ran — the client may have left the choice to it.
       */
      return { text, agent: typeof body?.agent === 'string' ? body.agent : '' };
    },
  };
};
