import { useCallback, useState } from 'react';
import { useAttachmentStore } from '@/features/attachment-paste/hooks/use-attachment-store';
import { RECORDING_TYPE, useVoiceRecording } from './use-voice-recording';

/**
 * What a finished recording hands over: the Org link to the stored audio
 * (`F-CI-005`).
 *
 * The link rather than the text, because the surfaces that record do not agree
 * on what "the text" is: a capture box holds a string, the note editor holds a
 * document that belongs to CodeMirror and to its undo history (`ADR-0080`).
 */
export type VoiceNoteLink = (link: string) => void;

/** Why a voice note did not happen. */
export type VoiceNoteFailure = 'microphone' | 'storage' | 'too-long';

/** A voice note's state, and its one action. */
export interface VoiceNote {
  /** Whether this environment can record at all. */
  readonly isSupported: boolean;
  /** Whether a recording is in progress. */
  readonly isRecording: boolean;
  /**
   * What went wrong the last time it was asked, or `null`.
   *
   * Three failures, told apart because they need different words: the microphone
   * would not open (a permission, which is the user's), the recording would not
   * be stored (a workspace problem), or it was past the size limit — a recording
   * "再试一次" can never fix, which is why the reason the store reports is passed
   * on instead of being flattened into one message (`ADR-0145`). None of them is
   * allowed to be silent.
   */
  readonly failure: VoiceNoteFailure | null;
  /** Starts recording, or ends one and hands over the link to what was stored. */
  readonly toggle: () => Promise<void>;
}

/** What the recording is stored as. */
const RECORDING_NAME = 'voice.webm';

/**
 * Records a voice note, stores it, and hands the link to the surface
 * (`F-CI-005`).
 *
 * Three places record — the journal's composer, the capture box, and the note
 * editor — and they are the same act: press once to open the microphone, press
 * again to close it, and what it produced becomes an attachment beside the
 * journal with a link where the user was writing. The order is not incidental:
 * the file is written **before** the link exists (`ADR-0012` §6), so a draft or
 * a document never points at something that is not there yet. Writing that rule
 * once, here, is what keeps the three from drifting apart — and it is why this
 * hook owns the microphone, the store and the failure, while the host owns only
 * where the link lands.
 *
 * A refused microphone is an answer rather than an exception: the permission is
 * the user's, the button stays where it is, and {@link VoiceNote.failure} is what
 * the surface says out loud. Swallowing it would leave a button that appears to
 * do nothing, which is the failure the whole capture path exists to avoid.
 *
 * @param onLink - Where the link to the stored recording goes.
 * @returns The recorder and its state.
 */
export const useVoiceNote = (
  onLink: VoiceNoteLink,
  options: { readonly noteId?: string } = {},
): VoiceNote => {
  const voice = useVoiceRecording();
  const { store } = useAttachmentStore(options);
  const [failure, setFailure] = useState<VoiceNoteFailure | null>(null);
  const { isRecording, start, stop } = voice;

  const toggle = useCallback(async () => {
    if (!isRecording) {
      setFailure(null);
      try {
        await start();
      } catch {
        setFailure('microphone');
      }
      return;
    }

    const recording = await stop();
    if (recording === null) {
      return;
    }

    const { links, refused } = await store([
      new File([recording], RECORDING_NAME, { type: RECORDING_TYPE }),
    ]);
    const link = links[0];
    if (link === undefined) {
      // Nothing was stored, and the store said why: a recording past the limit
      // is not a storage glitch, and "再试一次" is advice that cannot work.
      setFailure(refused[0]?.kind === 'too-large' ? 'too-long' : 'storage');
      return;
    }
    onLink(link);
  }, [isRecording, onLink, start, stop, store]);

  return { isSupported: voice.isSupported, isRecording, failure, toggle };
};
