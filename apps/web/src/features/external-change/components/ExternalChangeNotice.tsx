import { useEffect, useState, useSyncExternalStore } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  EXTERNAL_CHANGE_NOTICE_MS,
  externalChangeState,
  subscribeToExternalChanges,
} from '@/shared/lib/workspace/external-change';

/**
 * Says that the folder changed under the reader (`ADR-0004`).
 *
 * The workspace is plain text, so other programs write it: Emacs, a second
 * window, a syncing folder. The change counter already makes every view re-read
 * — which is the *correctness* half — and a view that quietly updates while
 * somebody is reading it is its own problem: text they just read changed, or a
 * line they were about to edit is not there any more.
 *
 * One line, in the corner, for eight seconds. It is not a dialog, because
 * nothing needs deciding: the change happened, the application is showing it
 * now, and the only useful thing to say is that it did.
 *
 * @returns The notice, or nothing.
 */
const ExternalChangeNotice = () => {
  const state = useSyncExternalStore(subscribeToExternalChanges, externalChangeState);
  const [dismissed, setDismissed] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  /*
   * Each announcement is a new one: the revision is what makes the notice
   * appear again when a second write lands while the first is still up, which is
   * what a syncing folder does.
   */
  useEffect(() => {
    if (state.revision === 0 || state.revision === dismissed) {
      return;
    }
    setIsVisible(true);
    const timer = setTimeout(() => {
      setIsVisible(false);
      setDismissed(state.revision);
    }, EXTERNAL_CHANGE_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [state.revision, dismissed]);

  if (!isVisible || state.revision === dismissed) {
    return null;
  }

  return (
    <aside
      aria-label="工作区在别处被改过"
      /* Its own card takes no pointer, so the page keeps its scroll (`ADR-0258`). */
      data-floating-notice
      /* Above the compact shell's bar on a narrow window (`ADR-0123`). */
      className="fixed bottom-16 left-4 z-40 flex items-center gap-2 rounded-card border border-border-default bg-bg-subtle px-3 py-2 shadow-overlay lg:bottom-4"
    >
      <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" className="text-text-secondary" />
      <p className="text-small text-text-secondary">
        工作区在别处被改过，已经重新读取。
      </p>
      <button
        type="button"
        onClick={() => {
          setIsVisible(false);
          setDismissed(state.revision);
        }}
        className="rounded-control px-1.5 text-label text-text-disabled transition-colors hover:text-text-primary"
      >
        知道了
      </button>
    </aside>
  );
};

export default ExternalChangeNotice;
