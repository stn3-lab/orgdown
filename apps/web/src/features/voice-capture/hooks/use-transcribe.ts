import { useMemo, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { createTranscribeBridge, TranscribeError } from '@/shared/api/transcribe-bridge';
import { clientEnv } from '@/shared/config/env';

/** What the interface can do with the transcriber. */
export interface Transcription {
  /** Whether a transcription is in flight. */
  readonly isRunning: boolean;
  /** Why the last attempt failed, or `null`. */
  readonly error: string | null;
  /**
   * Transcribes an attachment.
   * @param path - Workspace-relative path of the recording.
   * @returns The transcript, or `null` when it could not be produced.
   */
  readonly transcribe: (path: string) => Promise<string | null>;
}

/**
 * Reaches the local transcriber through the bridge (`F-CI-005`).
 *
 * Failures come back as a message rather than an exception: "no transcriber is
 * configured" is something the user can fix, and it is the bridge — which knows
 * what this machine has — that explains it.
 *
 * @returns The transcription state and its action.
 */
export const useTranscribe = (): Transcription => {
  const bridge = useMemo(() => createTranscribeBridge(clientEnv.apiBaseUrl), []);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transcribe = useMemoizedFn(async (path: string): Promise<string | null> => {
    setIsRunning(true);
    setError(null);
    try {
      return (await bridge.transcribe(path)).text;
    } catch (cause) {
      setError(cause instanceof TranscribeError ? cause.message : '转写失败。');
      return null;
    } finally {
      setIsRunning(false);
    }
  });

  return { isRunning, error, transcribe };
};
