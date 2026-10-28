import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import VoiceNoteButton from '@/features/voice-capture/components/VoiceNoteButton';
import { useVoiceNote } from '@/features/voice-capture/hooks/use-voice-note';
import { insertAtCaret } from '@/shared/lib/text/insert-at-caret';
import type { CaptureOrigin, CaptureSeed } from '../model/capture-seed';
import type { ShellCaptureContext } from '../model/capture-window';

interface CaptureFormProps {
  /**
   * What the form opens with: selected text, and where it came from.
   *
   * `null` while it is closed, and for a capture that starts from nothing — the
   * same box serves both (`F-CI-001`, `F-CI-004.7`).
   */
  readonly seed: CaptureSeed | null;
  /** Whether a capture is in flight. */
  readonly isSaving: boolean;
  /**
   * What the shell learned about what was in front (`ADR-0012` stage C2).
   *
   * A proposal like any other piece of context: it is shown, it can be dropped,
   * and nothing about the user's surroundings reaches the file unless they
   * submit with it attached (`ADR-0012` §2).
   */
  readonly shellContext?: ShellCaptureContext | null;
  /**
   * Stores the captured content.
   * @param content - Text typed by the user.
   * @param origin - Where the text came from, or `null` when the user dropped
   *   the association or there was none.
   * @param keepShellContext - Whether the frontmost-application facts go in the
   *   file; `false` when the user removed them, or there were none.
   */
  readonly onSubmit: (
    content: string,
    origin: CaptureOrigin | null,
    keepShellContext: boolean,
  ) => void;
  /** Dismisses the form without writing. */
  readonly onCancel: () => void;
}

/**
 * Names the application facts as one thing the user can recognise.
 * @param context - What the shell learned.
 * @returns A single-line label, or `null` when there is nothing to show.
 */
const contextLabel = (context: ShellCaptureContext): string | null => {
  const parts = [context.app, context.windowTitle].filter(
    (part): part is string => part !== null && part !== '',
  );
  return parts.length === 0 ? null : parts.join(' · ');
};

/**
 * The capture box itself (`F-CI-001`).
 *
 * Shared by the dialog and the capture window rather than written twice: the
 * two differ in how they are shown, never in what they ask or what they store,
 * and a second box would be a second set of rules about a capture.
 *
 * Copy follows the behavioural guidance in `docs/product/inbox.md`: the user is
 * asked to hand the thought over, not to file it.
 *
 * @param props - Component props.
 * @returns The rendered form.
 */
const CaptureForm = ({
  seed,
  isSaving,
  shellContext = null,
  onSubmit,
  onCancel,
}: CaptureFormProps) => {
  const [content, setContent] = useState('');
  /*
   * An origin is a proposal, not a fact about the capture: the user selected
   * text somewhere, but that does not mean the new thought belongs to it. A
   * document origin is removable for exactly that reason.
   */
  const [origin, setOrigin] = useState<CaptureOrigin | null>(null);
  /**
   * Whether the user has thrown the application facts away.
   *
   * Stored as the refusal rather than as the decision, so the facts are kept
   * exactly when they exist and nothing has to be kept in step: a separate
   * "keep" flag can disagree with the context for a render, and the two would
   * then describe different files.
   */
  const [dropsShellContext, setDropsShellContext] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const label = shellContext === null ? null : contextLabel(shellContext);
  const keepShellContext = label !== null && !dropsShellContext;

  /*
   * Caret to restore after a recording is linked. React re-renders the
   * controlled textarea with the new value, which would otherwise put the caret
   * at the end and lose the place the writer was in (`F-CI-005`).
   */
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  /** A finished recording becomes a link where the caret is, like a paste. */
  const voice = useVoiceNote(
    useCallback((link: string) => {
      const element = textareaRef.current;
      if (element === null) {
        return;
      }
      const insertion = insertAtCaret(
        element.value,
        element.selectionStart ?? element.value.length,
        element.selectionEnd ?? element.value.length,
        link,
      );
      pendingSelection.current = { start: insertion.caret, end: insertion.caret };
      setContent(insertion.text);
      element.focus();
    }, []),
  );

  useEffect(() => {
    setContent(seed?.text ?? '');
    setOrigin(seed?.origin ?? null);
    // A capture that is starting over gets the context back.
    setDropsShellContext(false);
    textareaRef.current?.focus();
  }, [seed]);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    const pending = pendingSelection.current;
    if (element !== null && pending !== null) {
      element.setSelectionRange(pending.start, pending.end);
      pendingSelection.current = null;
    }
  }, [content]);

  const submit = () => {
    if (content.trim() === '' || isSaving) {
      return;
    }
    onSubmit(content, origin, label !== null && keepShellContext);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <>
      <h2 className="text-h3-d font-semibold text-text-primary">丢给我就好，我帮你记住</h2>
      <p className="mt-1 text-small text-text-secondary">
        想法、待办、链接都可以。写完按 Cmd/Ctrl + Enter 即可。
      </p>

      {origin !== null && (
        <div className="mt-3 flex items-center gap-2 rounded-control bg-bg-ui px-3 py-2">
          {origin.kind === 'document' ? (
            <>
              <span className="text-label text-text-disabled">记下它来自</span>
              <span className="min-w-0 flex-1 truncate text-small text-text-primary">
                {origin.label}
              </span>
              <button
                type="button"
                onClick={() => setOrigin(null)}
                aria-label="不关联来源"
                className="rounded-[3px] px-1.5 py-0.5 text-label text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary"
              >
                取消关联
              </button>
            </>
          ) : (
            /*
             * The clipboard is where the text came from, not something recorded
             * about it: the user can edit or clear the text itself, which is the
             * whole "did I mean to capture this?" decision.
             */
            <>
              <span className="text-label text-text-disabled">内容来自剪贴板</span>
              <span className="min-w-0 flex-1" />
              <button
                type="button"
                onClick={() => setContent('')}
                aria-label="清空内容"
                className="rounded-[3px] px-1.5 py-0.5 text-label text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary"
              >
                清空
              </button>
            </>
          )}
        </div>
      )}

      {label !== null && (
        <div className="mt-2 flex items-center gap-2 rounded-control bg-bg-ui px-3 py-2">
          <span className="text-label text-text-disabled">
            {keepShellContext ? '记下你当时在用' : '不记来源应用'}
          </span>
          <span className="min-w-0 flex-1 truncate text-small text-text-secondary">{label}</span>
          <button
            type="button"
            onClick={() => setDropsShellContext((dropped) => !dropped)}
            aria-label={keepShellContext ? '不记录来源应用' : '记录来源应用'}
            className="rounded-[3px] px-1.5 py-0.5 text-label text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary"
          >
            {keepShellContext ? '不记录' : '记录'}
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        value={content}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setContent(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={6}
        aria-label="捕捉内容"
        placeholder="例如：读到一个关于间隔重复的观点……"
        className="mt-4 w-full resize-y rounded-[8px] border border-border-default bg-bg-subtle px-3 py-2.5 font-content-serif text-body text-text-primary outline-none focus:border-brand-primary"
      />

      <div className="mt-4 flex items-center gap-2">
        {/*
          The same voice-note control the journal's composer has (`F-CI-005`),
          in the box the shell opens from a global chord: a thought that arrives
          while the user is somewhere else is at least as likely to be spoken as
          typed, and the recording goes to the same place a typed capture does.
          Where the link lands is this box's caret, which is what the hook is
          handed.
        */}
        <div className="mr-auto flex items-center gap-2">
          <VoiceNoteButton voice={voice} />
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-8 items-center rounded-[8px] border border-border-default px-4 text-ui font-medium text-text-primary transition-colors hover:bg-bg-ui"
        >
          取消
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={content.trim() === '' || isSaving}
          className="inline-flex h-8 items-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {isSaving ? '保存中…' : '记下来'}
        </button>
      </div>
    </>
  );
};

export default CaptureForm;
