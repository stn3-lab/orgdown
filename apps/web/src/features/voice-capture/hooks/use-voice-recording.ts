import { useCallback, useRef, useState } from 'react';

/**
 * Voice notes (`F-CI-005`).
 *
 * Recording is the part a browser can do on its own: the microphone becomes a
 * blob, the blob becomes an attachment beside the journal, and the entry holds
 * a link to it (`ADR-0012` §6). Transcription is deliberately *not* here — it
 * needs a model, and the model OrgDown uses is the user's own agent or a local
 * transcriber, reached through the bridge rather than through the page.
 */

/** The slice of `MediaRecorder` this hook uses, declared so it can be faked. */
interface MediaRecorderLike {
  readonly mimeType: string;
  readonly state: string;
  ondataavailable: ((event: { readonly data: Blob }) => void) | null;
  onstop: (() => void) | null;
  start(): void;
  stop(): void;
}

/** The slice of a microphone stream this hook uses. */
interface MediaStreamLike {
  getTracks(): readonly { stop(): void }[];
}

/** What the page can do with the recorder. */
export interface VoiceRecorder {
  /** Whether this environment can record at all. */
  readonly isSupported: boolean;
  /** Whether a recording is in progress. */
  readonly isRecording: boolean;
  /** Starts recording; a permission prompt may appear. */
  readonly start: () => Promise<void>;
  /**
   * Stops and hands back what was recorded.
   * @returns The recording, or `null` when there was nothing to keep.
   */
  readonly stop: () => Promise<Blob | null>;
}

/** Name the recording is stored under, and its media type. */
export const RECORDING_TYPE = 'audio/webm';

/**
 * Records from the default microphone.
 * @returns The recorder.
 */
export const useVoiceRecording = (): VoiceRecorder => {
  const [isRecording, setIsRecording] = useState(false);
  const chunks = useRef<Blob[]>([]);
  const recorder = useRef<MediaRecorderLike | null>(null);
  const stream = useRef<MediaStreamLike | null>(null);

  const isSupported =
    typeof globalThis.MediaRecorder !== 'undefined' &&
    globalThis.navigator?.mediaDevices?.getUserMedia !== undefined;

  const start = useCallback(async () => {
    if (!isSupported || recorder.current !== null) {
      return;
    }

    const media = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
    const created = new globalThis.MediaRecorder(media) as unknown as MediaRecorderLike;
    chunks.current = [];
    created.ondataavailable = (event) => chunks.current.push(event.data);
    created.start();
    recorder.current = created;
    stream.current = media as unknown as MediaStreamLike;
    setIsRecording(true);
  }, [isSupported]);

  const stop = useCallback(async (): Promise<Blob | null> => {
    const current = recorder.current;
    if (current === null) {
      return null;
    }

    const finished = new Promise<Blob | null>((resolve) => {
      current.onstop = () => {
        for (const track of stream.current?.getTracks() ?? []) {
          // The microphone stays open until every track is stopped, and a
          // recording indicator that will not go away is alarming.
          track.stop();
        }
        const parts = chunks.current;
        chunks.current = [];
        resolve(parts.length === 0 ? null : new Blob(parts, { type: RECORDING_TYPE }));
      };
    });

    current.stop();
    recorder.current = null;
    stream.current = null;
    setIsRecording(false);
    return finished;
  }, []);

  return { isSupported, isRecording, start, stop };
};
