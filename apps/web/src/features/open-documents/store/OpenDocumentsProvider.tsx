import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  closeAllDocuments,
  closeDocument,
  closeOtherDocuments,
  forgetClosed,
  moveTab,
  NO_OPEN_DOCUMENTS,
  openDocument,
  pinNote,
  rememberClosed,
  renamePinned,
  renameTab,
  unpinNote,
  type OpenDocuments,
  type TabDrop,
} from '../model/open-documents';
import { OpenDocumentsContext, type OpenDocumentsHost } from './open-documents-context';

/**
 * Owns which notes the window has open (`F-OE-005` US-OE-005.1, `ADR-0089`).
 *
 * Above the routes, like the chat and the settings dialog, for the same reason:
 * a strip belongs to the window rather than to a page, so walking from one note
 * to the notes list and back does not close anything.
 *
 * The list **is** the workspace's, though: it is written to the settings file as
 * it changes (`openTabs`, `activeTab`, `pinnedNotes`), so closing the laptop and
 * opening it again resumes what was open — see the ADR for why that is a setting
 * and not a session.
 *
 * @param props - Component props.
 * @returns The provider element.
 */
export const OpenDocumentsProvider = ({ children }: { readonly children: ReactNode }) => {
  const { settings, updateSettings, status } = useWorkspace();
  const [documents, setDocuments] = useState<OpenDocuments>(NO_OPEN_DOCUMENTS);
  const [pinned, setPinned] = useState<readonly string[]>([]);
  /**
   * The notes whose tabs were closed, most recent first.
   *
   * Seeded and written with the rest: it is the same kind of fact as the tabs
   * and the pins — a session the workspace remembers (`AC-OE-005.5`).
   */
  const [recentlyClosed, setRecentlyClosed] = useState<readonly string[]>([]);

  /** The list the workspace file holds, in this provider's own shape. */
  const stored = useMemo(
    () => ({
      documents: {
        tabs: settings.openTabs ?? [],
        active: settings.activeTab ?? null,
      } as OpenDocuments,
      pinned: settings.pinnedNotes ?? [],
      recentlyClosed: settings.recentlyClosed ?? [],
    }),
    [settings.openTabs, settings.activeTab, settings.pinnedNotes, settings.recentlyClosed],
  );

  /*
   * The carrier resolves **after** the first paint (`ADR-0002`), so the file's
   * own list arrives a moment after this provider mounts. It is adopted during
   * the render that first sees a resolved workspace rather than in an effect,
   * because an effect would run after the writer below had already seen the
   * empty state and recorded it — which is how a restarted window forgot the
   * documents it was told to resume.
   *
   * Nothing is adopted once the reader has opened or pinned something: that is a
   * decision the file does not have yet, and the state on screen is the newer
   * one. Adopting happens once, when the workspace has just become readable.
   */
  const [adopted, setAdopted] = useState(false);
  if (!adopted && status !== 'resolving') {
    setAdopted(true);
    /*
     * The file's list is the session that was, and anything opened since the
     * workspace became readable is newer than it, so the two are **joined**
     * rather than one of them winning: a reader who clicked into a note while
     * the carrier was still being read keeps both that note and the ones they
     * left open.
     */
    setDocuments((current) => ({
      tabs: [
        ...stored.documents.tabs,
        ...current.tabs.filter((slug) => !stored.documents.tabs.includes(slug)),
      ],
      active: current.active ?? stored.documents.active,
    }));
    setPinned((current) => [
      ...stored.pinned,
      ...current.filter((slug) => !stored.pinned.includes(slug)),
    ]);
    /*
     * Newest first, so what the reader closed while the carrier was still being
     * read is *newer* than the file's list and goes in front of it.
     */
    setRecentlyClosed((current) => [
      ...current,
      ...stored.recentlyClosed.filter((slug) => !current.includes(slug)),
    ]);
  }

  /*
   * The settings are the record, so what differs from them is written. Comparing
   * against the file rather than against "the last thing I wrote" is what makes
   * this self-correcting: a restarted window that was handed a note while it was
   * still reading gets that note written back without a rule about first runs.
   */
  useEffect(() => {
    if (!adopted) {
      return;
    }
    const same =
      documents.active === stored.documents.active &&
      documents.tabs.length === stored.documents.tabs.length &&
      documents.tabs.every((slug, index) => slug === stored.documents.tabs[index]);
    if (same) {
      return;
    }
    void updateSettings({ openTabs: [...documents.tabs], activeTab: documents.active });
  }, [adopted, documents, stored, updateSettings]);

  /* The pinned list is written the same way, and for the same reason. */
  useEffect(() => {
    if (!adopted) {
      return;
    }
    const same =
      pinned.length === stored.pinned.length &&
      pinned.every((slug, index) => slug === stored.pinned[index]);
    if (same) {
      return;
    }
    void updateSettings({ pinnedNotes: [...pinned] });
  }, [adopted, pinned, stored, updateSettings]);

  /* And the closed list, which is the same kind of fact. */
  useEffect(() => {
    if (!adopted) {
      return;
    }
    const same =
      recentlyClosed.length === stored.recentlyClosed.length &&
      recentlyClosed.every((slug, index) => slug === stored.recentlyClosed[index]);
    if (same) {
      return;
    }
    void updateSettings({ recentlyClosed: [...recentlyClosed] });
  }, [adopted, recentlyClosed, stored, updateSettings]);

  const remember = useMemoizedFn((slug: string) => {
    setDocuments((current) => openDocument(current, slug, pinned));
    /*
     * A note that is open is not a note that was closed: the list holds what is
     * *not* on screen, so opening one from anywhere — a link, the switcher, the
     * list — takes it off.
     */
    setRecentlyClosed((current) => forgetClosed(current, slug));
  });

  const close = useMemoizedFn((slug: string): string | null => {
    const next = closeDocument(documents, slug);
    setDocuments(next);
    // Closing a tab is what this list is *for*; a no-op close records nothing.
    if (next !== documents) {
      setRecentlyClosed((current) => rememberClosed(current, slug));
    }
    return next.active;
  });

  const togglePin = useMemoizedFn((slug: string) => {
    setPinned((current) =>
      current.includes(slug) ? unpinNote(current, slug) : pinNote(current, slug),
    );
  });

  const move = useMemoizedFn((slug: string, drop: TabDrop) => {
    const placement = moveTab(documents, pinned, slug, drop);
    setDocuments(placement.documents);
    setPinned(placement.pinned);
  });

  const closeOthers = useMemoizedFn((): string | null => {
    const next = closeOtherDocuments(documents, pinned);
    setDocuments(next);
    for (const slug of documents.tabs.filter((tab) => !next.tabs.includes(tab))) {
      setRecentlyClosed((current) => rememberClosed(current, slug));
    }
    return next.active;
  });

  const closeAll = useMemoizedFn((): string | null => {
    const next = closeAllDocuments(documents, pinned);
    setDocuments(next);
    for (const slug of documents.tabs.filter((tab) => !next.tabs.includes(tab))) {
      setRecentlyClosed((current) => rememberClosed(current, slug));
    }
    return next.active;
  });

  const reopenClosed = useMemoizedFn((): string | null => {
    const [slug] = recentlyClosed;
    if (slug === undefined) {
      return null;
    }
    setDocuments((current) => openDocument(current, slug, pinned));
    setRecentlyClosed((current) => forgetClosed(current, slug));
    return slug;
  });

  const rename = useMemoizedFn((from: string, to: string) => {
    setDocuments((current) => renameTab(current, from, to));
    setPinned((current) => renamePinned(current, from, to));
  });

  const forget = useMemoizedFn((slug: string) => {
    setDocuments((current) => closeDocument(current, slug));
    setPinned((current) => unpinNote(current, slug));
    // A note that is gone is not a note that can be reopened.
    setRecentlyClosed((current) => forgetClosed(current, slug));
  });

  const value = useMemo<OpenDocumentsHost>(
    () => ({
      ...documents,
      pinned,
      recentlyClosed,
      remember,
      close,
      togglePin,
      move,
      closeOthers,
      closeAll,
      reopenClosed,
      rename,
      forget,
    }),
    [
      documents,
      pinned,
      recentlyClosed,
      remember,
      close,
      togglePin,
      move,
      closeOthers,
      closeAll,
      reopenClosed,
      rename,
      forget,
    ],
  );

  return (
    <OpenDocumentsContext.Provider value={value}>{children}</OpenDocumentsContext.Provider>
  );
};
