import { describe, expect, it, vi } from 'vitest';
import { createTranscribeBridge, TranscribeError, type TranscribeBridge } from './transcribe-bridge';
import type { FetchLike } from './agent-bridge';

/** A bridge that answers with one response. */
const bridgeAnswering = (
  status: number,
  body: string,
): { readonly bridge: TranscribeBridge; readonly fetchImpl: FetchLike } => {
  const fetchImpl = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  }));
  return { bridge: createTranscribeBridge('', fetchImpl), fetchImpl };
};

describe('createTranscribeBridge', () => {
  it('asks the bridge to transcribe one attachment', async () => {
    const { bridge, fetchImpl } = bridgeAnswering(200, JSON.stringify({ text: '一段话' }));

    await expect(bridge.transcribe('journal/attachments/voice.webm')).resolves.toEqual({
      text: '一段话',
    });
    expect(fetchImpl).toHaveBeenCalledWith('/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: 'journal/attachments/voice.webm' }),
    });
  });

  it('passes on what the bridge said was wrong', async () => {
    const { bridge } = bridgeAnswering(
      503,
      JSON.stringify({ error: 'No transcriber is configured.' }),
    );

    const error = await bridge.transcribe('journal/attachments/a.webm').catch((cause: unknown) => cause);

    assertTranscribeError(error, 503, /No transcriber is configured/);
  });

  it('says the bridge is unreachable rather than blaming the recording', async () => {
    const fetchImpl: FetchLike = async () => {
      throw new Error('ECONNREFUSED');
    };

    const error = await createTranscribeBridge('', fetchImpl)
      .transcribe('journal/attachments/a.webm')
      .catch((cause: unknown) => cause);

    assertTranscribeError(error, 0, /local bridge/);
  });

  it('refuses an answer that is not text', async () => {
    const { bridge } = bridgeAnswering(200, JSON.stringify({}));

    const error = await bridge.transcribe('journal/attachments/a.webm').catch((cause: unknown) => cause);

    assertTranscribeError(error, 502, /no text/);
  });
});

/**
 * Asserts a caught value is the bridge's own error.
 * @param error - Caught value.
 * @param status - Expected status.
 * @param message - Expected message pattern.
 */
const assertTranscribeError = (error: unknown, status: number, message: RegExp): void => {
  expect(error).toBeInstanceOf(TranscribeError);
  expect((error as TranscribeError).status).toBe(status);
  expect((error as TranscribeError).message).toMatch(message);
};
