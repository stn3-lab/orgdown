import { useCallback, useEffect, useState } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalRepository } from '@/app/providers/use-workspace-repositories';
import { readClipboardText } from '@/shared/lib/clipboard/read-clipboard-text';
import { findFirstUrl } from '@/shared/lib/text/find-first-url';
import { clipboardSeed, type CaptureOrigin, type CaptureSeed } from '../model/capture-seed';
import {
  onShellCaptureOpen,
  readShellBridge,
  type CaptureWindowRequest,
} from '../model/capture-window';
import CaptureForm from './CaptureForm';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface CaptureWindowProps {
  /** What the URL asked this window to be (`ADR-0012` stage C2). */
  readonly request: CaptureWindowRequest;
}

/**
 * The capture window (`F-CI-004`, `ADR-0012` stage C2).
 *
 * One window, two chords: `?capture=blank` asks for a capture from scratch and
 * `?capture=context` for one that carries what was in front. The window is the
 * writer, which is why the shell opens one instead of writing the file itself —
 * the renderer is what holds the workspace (`ADR-0012` §4).
 *
 * It is also the surface a browser can open directly. Without a shell there is
 * nobody to hide it and nothing to ask about the surroundings, so the context
 * comes from the URL when one is given and the box simply stays open.
 *
 * @param props - Component props.
 * @returns The rendered capture surface.
 */
const CaptureWindow = ({ request }: CaptureWindowProps) => {
  const { status, settings } = useWorkspace();
  const repository = useJournalRepository();
  /** Same rule as everywhere else: nothing is accepted while the carrier is provisional. */
  const isReady = status !== 'resolving';
  // Read once: which shell this page is inside cannot change while it is open.
  const [bridge] = useState(() => readShellBridge());

  /*
   * The address says what this window is, and the shell corrects it a moment
   * later: in a browser the URL is the only thing that knows, and inside the
   * shell the same window is reused for both chords, so the answer has to
   * arrive per capture rather than per load (`ADR-0012` §4).
   *
   * `null` means "not answered yet", which is deliberately not the same as
   * "nothing to record": until the shell has said whether this capture may read
   * anything, nothing is read. The box itself is on screen and usable the whole
   * time — that is what "context is enriched after the box is open" buys.
   */
  const [current, setCurrent] = useState<CaptureWindowRequest | null>(
    bridge === null ? request : null,
  );
  /*
   * A blank capture records nothing about the surroundings (`ADR-0012` §3), so
   * the context is dropped here as well as in the address: the two chords differ
   * in exactly this, and the window is the last place that can make it true.
   */
  const shellContext = current !== null && current.mode === 'context' ? current.context : null;
  const [seed, setSeed] = useState<CaptureSeed>({ text: '', origin: null });
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Bumped for every capture this window is asked to make, reuse included. */
  const [captureId, setCaptureId] = useState(0);

  /**
   * Starts a fresh capture.
   *
   * The shell shows one window for every capture of the session, so the second
   * one arrives at a page that is already open: the box has to be emptied and
   * the surroundings re-read rather than inherited from the last thought.
   */
  const beginCapture = useCallback(() => {
    setSeed({ text: '', origin: null });
    setNotice(null);
    setCaptureId((count) => count + 1);
  }, []);

  /*
   * Context is enriched after the box is open, never before it (`ADR-0012` §4):
   * a capture that waits for the frontmost application trades the user's
   * thought for a metadata field, so the shell's answer lands here late or not
   * at all and the box works either way.
   */
  useEffect(() => {
    if (bridge === null) {
      return;
    }

    let cancelled = false;
    // Which capture this is, not which page: the same window answers again for
    // the next chord.
    void bridge
      .readCaptureRequest()
      .then((answer) => {
        if (!cancelled) {
          setCurrent(answer);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [bridge, captureId]);

  useEffect(() => {
    return onShellCaptureOpen(beginCapture);
  }, [beginCapture]);

  /*
   * The clipboard is read here for the same reason the in-application shortcut
   * reads it — "I just copied something" — and under the same rule: only when
   * the workspace opted in, only at the moment of capture, and never in the
   * background (`ADR-0012` §5). A blank capture reads nothing.
   */
  useEffect(() => {
    if (
      current === null ||
      current.mode !== 'context' ||
      current.withheld ||
      settings.clipboardCapture !== true
    ) {
      return;
    }

    let cancelled = false;
    void readClipboardText().then((text) => {
      if (!cancelled && text !== null) {
        setSeed((current) => (current.text === '' ? clipboardSeed(text) : current));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [captureId, current, settings.clipboardCapture]);

  /*
   * A capture window is a window, so Escape means "not now" — the same key the
   * dialog uses (`F-CI-001`). The draft is dropped rather than kept: the shell
   * hides the window, and a thought kept out of sight is one the user will not
   * remember to come back for.
   */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      // The input method's Escape cancels its candidate window, not this window
      // (`ADR-0287`).
      if (isImeComposing(event)) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        bridge?.dismissCapture();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [bridge]);

  const handleSubmit = (
    content: string,
    /*
     * The only origin a window can have is the clipboard, which the file never
     * records; `:CAPTURED_FROM:` needs the application's own selection.
     */
    _origin: CaptureOrigin | null,
    keepContext: boolean,
  ): void => {
    void (async () => {
      setIsSaving(true);
      setNotice(null);
      try {
        await repository.capture(content, {
          sourceUrl: findFirstUrl(content),
          /*
           * A window has no selection, so nothing here becomes
           * `:CAPTURED_FROM:` — and the clipboard never does either, because it
           * is where the text was picked up rather than a fact about the notes
           * (`ADR-0012` §5).
           */
          capturedApp: keepContext ? shellContext?.app ?? null : null,
          capturedWindow: keepContext ? shellContext?.windowTitle ?? null : null,
        });
        setSeed({ text: '', origin: null });
        if (bridge !== null) {
          // The window has done its job; the shell hides it.
          bridge.completeCapture();
          return;
        }
        /*
         * A browser has no shell to hide the window, so the box stays — empty,
         * rather than refilled from the clipboard the user just handed over.
         */
        setSeed({ text: '', origin: null });
        setNotice('已记进 Inbox。');
      } catch {
        setNotice('没能写进工作区，内容还在框里。');
      } finally {
        setIsSaving(false);
      }
    })();
  };

  return (
    /*
     * The native capture window is already the window. Its surface fills that
     * window rather than drawing a second rounded, shadowed card inside it.
     * Only macOS Electron receives the hiddenInset drag strip; a browser and
     * every other host start at the content.
     */
    <div className="app-canvas min-h-screen px-5 pb-5 pt-5 text-text-primary">
      <div aria-hidden="true" data-window-drag data-window-drag-row className="-mx-5 -mt-5" />
      <div className="mx-auto w-full max-w-[560px] rounded-content-card border border-border-content bg-bg-content p-6 shadow-content">
        {isReady ? (
          <CaptureForm
            seed={seed}
            isSaving={isSaving}
            shellContext={shellContext}
            onSubmit={handleSubmit}
            onCancel={() => bridge?.dismissCapture()}
          />
        ) : (
          <p className="text-small text-text-secondary">正在打开工作区…</p>
        )}
        {notice !== null && (
          <p role="status" className="mt-3 text-small text-text-disabled">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
};

export default CaptureWindow;
