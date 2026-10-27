import { useState } from 'react';
import { Keyboard } from 'lucide-react';
import { isCaptureShortcut } from '@orgdown/orgdown-core';
import { PAGE_SETTINGS_ROW_CLASS } from '@/shared/components/layouts/PageFrame';
import { chordFromKeyEvent, describeChord } from '../model/capture-chord';

interface CaptureChordRowProps {
  /** What this chord is for, as a row label. */
  readonly label: string;
  /** One line under it saying what the chord does. */
  readonly detail: string;
  /** The chord as stored. */
  readonly chord: string;
  /** The other chord, so the two cannot be set to the same keys. */
  readonly takenBy: string;
  /** Keeps a chord the user recorded. */
  readonly onRecord: (chord: string) => void;
}

/**
 * One capture chord, shown and changeable (`F-CI-004`).
 *
 * The chords belong to the desktop shell — it is the half that can register a
 * key with the operating system — so this row is a recorder rather than a text
 * field: the user presses the combination they want, sees it written the way a
 * keyboard is read, and is told when it cannot be used. A field that accepted
 * `⌘⇧I` as typed text would be a settings screen for a format.
 *
 * @param props - Component props.
 * @returns The rendered row.
 */
const CaptureChordRow = ({
  label,
  detail,
  chord,
  takenBy,
  onRecord,
}: CaptureChordRowProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** Takes a key press while recording, and either keeps it or says why not. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    if (event.key === 'Escape') {
      setIsRecording(false);
      setProblem(null);
      return;
    }

    const next = chordFromKeyEvent(event);
    if (next === null) {
      // A modifier on its own, or a bare letter: `isCaptureShortcut` refuses the
      // second one because registering it would take that key from every other
      // application on the machine.
      setProblem('这个组合用不了：至少要有一个修饰键，或者用 F1–F24。');
      return;
    }
    if (next === takenBy) {
      setProblem('另一个捕捉用的是同一组键，换一组。');
      return;
    }
    if (!isCaptureShortcut(next)) {
      setProblem('这个组合用不了。');
      return;
    }

    setProblem(null);
    setIsRecording(false);
    onRecord(next);
  };

  return (
    <div className={`${PAGE_SETTINGS_ROW_CLASS} flex items-start justify-between gap-3 px-1`}>
      <div className="min-w-0">
        <p className="text-small text-text-secondary">{label}</p>
        <p className="mt-0.5 text-label text-text-disabled">{detail}</p>
        {problem !== null && <p className="mt-1 text-label text-functional-error">{problem}</p>}
      </div>
      <button
        type="button"
        aria-label={`${label}的快捷键：${describeChord(chord)}`}
        aria-pressed={isRecording}
        onClick={() => {
          setIsRecording(true);
          setProblem(null);
        }}
        onKeyDown={isRecording ? onKeyDown : undefined}
        onBlur={() => setIsRecording(false)}
        className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-label transition-colors ${
          isRecording
            ? 'border-brand-primary bg-brand-primary/10 text-text-primary'
            : 'border-border-default text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary'
        }`}
      >
        <Keyboard size={12} aria-hidden="true" />
        {isRecording ? '按下想要的组合…' : describeChord(chord)}
      </button>
    </div>
  );
};

export default CaptureChordRow;
