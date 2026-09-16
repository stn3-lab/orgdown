/**
 * Client for the bridge's transcription endpoint (`F-CI-005`).
 *
 * The audio never leaves the machine: the bridge hands the file to a program
 * the user installed and returns its text. What the browser cannot do is run
 * that program, which is why this is a request and not a page feature.
 */

import type { FetchLike } from './agent-bridge';

/** What the bridge answers, or why it did not. */
export interface TranscribeAnswer {
  readonly text: string;
}

/** The endpoint, as the application sees it. */
export interface TranscribeBridge {
  /**
   * Transcribes one attachment.
   * @param path - Workspace-relative path under `journal/attachments/`.
   * @returns The transcript.
   */
  transcribe(path: string): Promise<TranscribeAnswer>;
}

/** Raised when the bridge cannot transcribe. */
export class TranscribeError extends Error {
  /** HTTP status the bridge answered with, or `0` for a transport failure. */
  readonly status: number;

  /**
   * @param message - Explanation, safe to show a user.
   * @param status - HTTP status, or `0` when the bridge was unreachable.
   */
  constructor(message: string, status: number) {
    super(message);
    this.name = 'TranscribeError';
    this.status = status;
  }
}

/**
 * Creates the client.
 * @param baseUrl - Origin of the bridge; empty means same-origin.
 * @param fetchImpl - Fetch implementation, injectable for tests.
 * @returns The client.
 */
export const createTranscribeBridge = (
  baseUrl: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): TranscribeBridge => ({
  transcribe: async (path) => {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}/transcribe`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path }),
      });
    } catch {
      throw new TranscribeError(
        'Could not reach the local bridge, which is what runs the transcriber.',
        0,
      );
    }

    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      body = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
    } catch {
      body = null;
    }

    if (!response.ok) {
      const message =
        typeof body?.error === 'string' ? body.error : `The bridge answered ${response.status}.`;
      throw new TranscribeError(message, response.status);
    }

    if (typeof body?.text !== 'string') {
      throw new TranscribeError('The bridge returned no text.', 502);
    }
    return { text: body.text };
  },
});
