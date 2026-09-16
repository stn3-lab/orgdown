import { useMemo, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import { createAgentBridge, type AgentAnswer } from '@/shared/api/agent-bridge';
import { clientEnv } from '@/shared/config/env';

/** State and actions for AI assistance. */
export interface AiAssist {
  /** Whether a prompt is in flight. */
  readonly isRunning: boolean;
  /** Explanation of the last failure, or `null`. */
  readonly error: string | null;
  /**
   * Runs a prompt through the local agent.
   *
   * The answer carries the agent's own id as well as its text, because the
   * interface has to be able to say which model replied (`F-IA-007`
   * AC-US1-10).
   *
   * @param prompt - Prompt text.
   * @returns The answer, or `null` when it failed.
   */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
  /**
   * Runs a prompt the user did not ask for, without disturbing them.
   *
   * Same call, quieter failure: unattended work must not turn a capture into an
   * error message about an agent the user may not even want installed.
   *
   * @param prompt - Prompt text.
   * @returns The answer, or `null` when there was none.
   */
  readonly runQuietly: (prompt: string) => Promise<AgentAnswer | null>;
  /** Clears the last failure. */
  readonly dismissError: () => void;
}

/**
 * Talks to the local agent bridge (`ADR-0008`).
 *
 * Failures come back as a message rather than an exception, because every
 * failure here is something the user can act on — start the bridge, install an
 * agent — and the explanation comes from the bridge, which knows what the
 * browser cannot.
 *
 * @returns The assist state and its actions.
 */
export const useAiAssist = (): AiAssist => {
  const bridge = useMemo(() => createAgentBridge(clientEnv.apiBaseUrl), []);
  // The workspace, not the bridge, remembers which agent the user prefers, so
  // the choice travels with the notes (ADR-0008 keeps the bridge stateless).
  const { settings } = useWorkspace();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useMemoizedFn(async (prompt: string): Promise<AgentAnswer | null> => {
    setIsRunning(true);
    setError(null);
    try {
      const agent = settings.preferredAgent ?? undefined;
      return await bridge.run(agent === undefined ? { prompt } : { prompt, agent });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The agent failed.');
      return null;
    } finally {
      setIsRunning(false);
    }
  });

  /**
   * The unattended variant.
   *
   * It leaves `isRunning` and `error` alone on purpose: the journal should not
   * flicker a spinner, and a background suggestion that failed is not news the
   * user asked for. The next manual action explains itself as usual.
   */
  const runQuietly = useMemoizedFn(async (prompt: string): Promise<AgentAnswer | null> => {
    try {
      const agent = settings.preferredAgent ?? undefined;
      return await bridge.run(agent === undefined ? { prompt } : { prompt, agent });
    } catch {
      return null;
    }
  });

  return {
    isRunning,
    error,
    run,
    runQuietly,
    dismissError: useMemoizedFn(() => setError(null)),
  };
};
