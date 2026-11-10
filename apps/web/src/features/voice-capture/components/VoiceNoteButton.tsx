import { Mic } from 'lucide-react';
import type { VoiceNote } from '../hooks/use-voice-note';

/** The two shapes the control is drawn in. */
export type VoiceNoteButtonVariant = 'chip' | 'icon';

interface VoiceNoteButtonProps {
  /** The recorder this button drives. */
  readonly voice: VoiceNote;
  /**
   * `chip` names what pressing it does; `icon` is the toolbar's glyph button.
   *
   * Two shapes because the two places it lives are different kinds of row: a
   * composer's action row names its actions, and the writing surface's action row
   * is a line of icons that the page's own notice answers for. What does not
   * differ is the state — both tint towards `functional-error` while the
   * microphone is open, both carry the same labels, and both disappear where
   * there is nothing to record with.
   */
  readonly variant?: VoiceNoteButtonVariant;
}

/** What a failure is called, in the words the interface uses. */
const failureMessage = (failure: VoiceNote['failure']): string | null =>
  failure === 'microphone'
    ? '没能打开麦克风'
    : failure === 'storage'
      ? '这段录音没能存下来'
      : failure === 'too-long'
        ? '这段录音超过了 25 MB 的上限'
        : null;

/**
 * The one voice-note control (`F-CI-005`, `ADR-0093`).
 *
 * Every surface that can record shows this: a quiet chip or a glyph that names
 * what pressing it will do — 「录音」, then 「结束」 while the microphone is open —
 * and takes the error colour while it is. A surface that drew its own would be a
 * second answer to "what does recording look like", which is exactly what a user
 * compares between the composer, the capture box and the editor.
 *
 * Nothing is drawn where the environment cannot record: a button that cannot
 * work is worse than a button that is not there, and a browser without
 * `MediaRecorder` (or without a microphone) is a browser, not a broken app.
 *
 * The chip says why a recording did not happen; the glyph leaves that to the
 * surface it sits in, which already has a line for exactly this ("one message per
 * page" is what keeps a toolbar from growing a paragraph).
 *
 * @param props - Component props.
 * @returns The rendered control, or nothing when recording is unavailable.
 */
const VoiceNoteButton = ({ voice, variant = 'chip' }: VoiceNoteButtonProps) => {
  if (!voice.isSupported) {
    return null;
  }

  const message = failureMessage(voice.failure);
  const label = voice.isRecording ? '结束录音' : '录音';
  const tint = voice.isRecording
    ? 'bg-functional-error/15 text-functional-error'
    : 'text-text-disabled hover:bg-bg-ui-hover hover:text-text-primary';

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={() => {
          void voice.toggle();
        }}
        aria-pressed={voice.isRecording}
        aria-label={label}
        title={label}
        className={`rounded-full p-2 transition-colors ${tint}`}
      >
        <Mic aria-hidden="true" size={18} />
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void voice.toggle();
        }}
        aria-pressed={voice.isRecording}
        aria-label={label}
        className={`flex items-center gap-1 rounded-full px-2 py-1 text-label transition-colors ${tint}`}
      >
        <Mic aria-hidden="true" className="h-3.5 w-3.5" />
        {voice.isRecording ? '结束' : '录音'}
      </button>
      {/*
        Said out loud rather than shown by a button that does nothing: a refused
        microphone is the user's own decision, and the one thing they need to know
        is that the app heard it.
      */}
      {message !== null && (
        <span role="status" className="text-label text-functional-error">
          {message}
        </span>
      )}
    </>
  );
};

export default VoiceNoteButton;
