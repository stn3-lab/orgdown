import { useMemoizedFn } from 'ahooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type {
  OrgDocumentChange,
  OrgEditorHandle,
} from '@/features/org-editor';
import {
  appendJournalVirtualDocument,
  composeJournalVirtualDocument,
  journalEntriesInTimelineOrder,
  journalSegmentAt,
  mapJournalVirtualChange,
  prependJournalVirtualDocument,
  type JournalVirtualDocument,
  type JournalVirtualSegment,
} from './journal-virtual-document';
import { setJournalSegments } from './journal-stream-decorations';

/** How long typing rests before the affected entries write themselves. */
const SAVE_DELAY = 500;

interface DirtyEntry {
  readonly ref: JournalEntryRef;
  readonly content: string;
}

interface UseJournalDocumentMappingOptions {
  /** Entries as the carrier returned them. */
  readonly entries: readonly JournalEntryRef[];
  /** Writes one entry back to its bucket. */
  readonly onSave: (ref: JournalEntryRef, content: string) => Promise<void>;
  /** Reports a failed write without discarding the editor's text. */
  readonly onSaveError?: ((error: unknown) => void) | undefined;
}

/**
 * Owns the mapping between one editable virtual document and many bucket files.
 *
 * The display layer receives only a document snapshot and an editor handle. It
 * never reads a repository or decides which bucket a transaction belongs to.
 *
 * @param options - Entries, write callback and error callback.
 * @returns The initial text, structural document and mapping operations.
 */
export const useJournalDocumentMapping = ({
  entries,
  onSave,
  onSaveError,
}: UseJournalDocumentMappingOptions) => {
  const editorRef = useRef<OrgEditorHandle>(null);
  const initialDocument = useRef<JournalVirtualDocument | null>(null);
  if (initialDocument.current === null) {
    initialDocument.current = composeJournalVirtualDocument(entries);
  }
  const documentRef = useRef<JournalVirtualDocument>(initialDocument.current);
  const [document, setDocument] = useState<JournalVirtualDocument>(
    initialDocument.current,
  );
  const [initialText] = useState(initialDocument.current.text);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedContents = useRef(
    new Map(
      initialDocument.current.segments.map((segment) => [
        segment.ref.entry.id,
        segment.ref.entry.content,
      ]),
    ),
  );
  const dirty = useRef(new Map<string, DirtyEntry>());
  const queues = useRef(new Map<string, Promise<void>>());
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);
  /** A structural edit already updated the range map before dispatch. */
  const structuralChange = useRef(false);

  const saveEntry = useMemoizedFn(onSave);
  const reportSaveError = useMemoizedFn((error: unknown) => {
    if (mounted.current) {
      setSaveError('有记录没存上。');
    }
    onSaveError?.(error);
  });

  const publishDocument = useMemoizedFn(() => {
    if (mounted.current) {
      setDocument(documentRef.current);
    }
  });

  const enqueueSave = useMemoizedFn((item: DirtyEntry): Promise<void> => {
    const id = item.ref.entry.id;
    const previous = queues.current.get(id) ?? Promise.resolve();
    const task = previous
      .catch(() => undefined)
      .then(async () => {
        await saveEntry(item.ref, item.content);
        savedContents.current.set(id, item.content);
        const current = dirty.current.get(id);
        if (current?.content === item.content) {
          dirty.current.delete(id);
        }
        if (mounted.current) {
          setSaveError(null);
        }
      })
      .catch((error: unknown) => {
        reportSaveError(error);
      });
    queues.current.set(id, task);
    void task.finally(() => {
      if (queues.current.get(id) === task) {
        queues.current.delete(id);
      }
    });
    return task;
  });

  const flush = useMemoizedFn(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    await Promise.all(
      [...dirty.current.values()].map((item) => enqueueSave(item)),
    );
  });

  const scheduleFlush = useMemoizedFn(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void flush();
    }, SAVE_DELAY);
  });

  /**
   * Routes one CodeMirror transaction to the files it touched.
   *
   * Only changed ranges are read back. A keystroke therefore does not copy a
   * large journal into a string on every transaction.
   */
  const handleDocumentChange = useMemoizedFn(
    (change: OrgDocumentChange): void => {
      if (structuralChange.current) {
        structuralChange.current = false;
        return;
      }
      const mapped = mapJournalVirtualChange(
        documentRef.current,
        (from, to) => change.doc.sliceString(from, to),
        change.ranges,
      );
      documentRef.current = {
        ...documentRef.current,
        segments: mapped.segments,
        days: mapped.days,
      };
      for (const item of mapped.changed) {
        if (savedContents.current.get(item.ref.entry.id) === item.content) {
          dirty.current.delete(item.ref.entry.id);
        } else {
          dirty.current.set(item.ref.entry.id, item);
        }
      }
      if (dirty.current.size > 0) {
        scheduleFlush();
      }
    },
  );

  const insertOlder = useMemoizedFn(
    (olderEntries: readonly JournalEntryRef[]): void => {
      if (olderEntries.length === 0) {
        return;
      }
      const currentText = editorRef.current?.text();
      if (currentText === undefined) {
        return;
      }
      const next = prependJournalVirtualDocument(
        documentRef.current,
        currentText,
        olderEntries,
      );
      const insertedLength = next.text.length - currentText.length;
      for (const entry of olderEntries) {
        savedContents.current.set(entry.entry.id, entry.entry.content);
      }
      documentRef.current = next;
      structuralChange.current = true;
      editorRef.current?.applyChanges(
        [{ from: 0, to: 0, insert: next.text.slice(0, insertedLength) }],
        {
          preserveViewport: true,
          effects: [setJournalSegments.of(next.segments)],
        },
      );
      publishDocument();
    },
  );

  const appendEntries = useMemoizedFn(
    (newerEntries: readonly JournalEntryRef[]): void => {
      if (newerEntries.length === 0) {
        return;
      }
      const currentText = editorRef.current?.text();
      if (currentText === undefined) {
        return;
      }
      const next = appendJournalVirtualDocument(
        documentRef.current,
        currentText,
        newerEntries,
      );
      const inserted = next.text.slice(currentText.length);
      for (const entry of newerEntries) {
        savedContents.current.set(entry.entry.id, entry.entry.content);
      }
      documentRef.current = next;
      structuralChange.current = true;
      editorRef.current?.applyChanges(
        [
          {
            from: currentText.length,
            to: currentText.length,
            insert: inserted,
          },
        ],
        {
          preserveViewport: true,
          effects: [setJournalSegments.of(next.segments)],
        },
      );
      publishDocument();
      requestAnimationFrame(() => {
        editorRef.current?.scrollToEnd();
      });
    },
  );

  /**
   * Replaces the composed document when the set or order changes.
   *
   * Dirty entries keep what the writer typed; clean entries adopt their new
   * file value. Appends and prepends keep their specialized paths so
   * CodeMirror can preserve a scroll snapshot around history growth.
   */
  const syncEntries = useMemoizedFn(
    (nextEntries: readonly JournalEntryRef[]): void => {
      const currentText = editorRef.current?.text();
      if (currentText === undefined) {
        return;
      }
      const currentContents = new Map(
        documentRef.current.segments.map((segment) => [
          segment.ref.entry.id,
          currentText.slice(segment.from, segment.to),
        ]),
      );
      const nextRefs = nextEntries.map((ref): JournalEntryRef => {
        const current = currentContents.get(ref.entry.id);
        return current === undefined || !dirty.current.has(ref.entry.id)
          ? ref
          : {
              ...ref,
              entry: { ...ref.entry, content: current },
            };
      });
      const next = composeJournalVirtualDocument(nextRefs);
      const onlyTrailingBlankLines =
        currentText.startsWith(next.text) &&
        /^\n+$/u.test(currentText.slice(next.text.length));

      if (next.text === currentText || onlyTrailingBlankLines) {
        /*
         * A refresh may carry the file's normalised text after the editor has
         * already accepted a trailing newline. Replacing the document here
         * removes the caret and makes a deliberate blank line look like an
         * abandoned edit. Keep the local tail, but adopt the latest refs.
         */
        const nextRefById = new Map(
          next.segments.map((segment) => [
            segment.ref.entry.id,
            segment.ref,
          ]),
        );
        documentRef.current = {
          ...documentRef.current,
          text: currentText,
          segments: documentRef.current.segments.map((segment) => ({
            ...segment,
            ref: nextRefById.get(segment.ref.entry.id) ?? segment.ref,
          })),
        };
        editorRef.current?.applyEffects([
          setJournalSegments.of(documentRef.current.segments),
        ]);
        for (const ref of nextEntries) {
          if (!dirty.current.has(ref.entry.id)) {
            savedContents.current.set(ref.entry.id, ref.entry.content);
          }
        }
        return;
      }

      const present = new Set(nextEntries.map((ref) => ref.entry.id));
      for (const id of currentContents.keys()) {
        if (!present.has(id)) {
          dirty.current.delete(id);
          savedContents.current.delete(id);
        }
      }
      for (const ref of nextEntries) {
        if (!dirty.current.has(ref.entry.id)) {
          savedContents.current.set(ref.entry.id, ref.entry.content);
        }
      }

      documentRef.current = next;
      structuralChange.current = true;
      editorRef.current?.applyChanges(
        [{ from: 0, to: currentText.length, insert: next.text }],
        {
          preserveViewport: true,
          effects: [setJournalSegments.of(next.segments)],
        },
      );

      for (const segment of next.segments) {
        const content = next.text.slice(segment.from, segment.to);
        if (savedContents.current.get(segment.ref.entry.id) === content) {
          dirty.current.delete(segment.ref.entry.id);
        } else {
          dirty.current.set(segment.ref.entry.id, {
            ref: segment.ref,
            content,
          });
        }
      }
      if (dirty.current.size > 0) {
        scheduleFlush();
      }
      publishDocument();
    },
  );

  const orderedEntries = useMemo(
    () => journalEntriesInTimelineOrder(entries),
    [entries],
  );

  const segmentAt = useMemoizedFn(
    (position: number): JournalVirtualSegment | null =>
      journalSegmentAt(documentRef.current.segments, position),
  );

  const textIn = useMemoizedFn(
    (from: number, to: number): string =>
      editorRef.current?.text().slice(from, to) ?? '',
  );

  const revealEntry = useMemoizedFn((entryId: string): void => {
    const segment = documentRef.current.segments.find(
      ({ ref }) => ref.entry.id === entryId,
    );
    if (segment !== undefined) {
      editorRef.current?.revealPosition(segment.from, { y: 'center' });
    }
  });

  useEffect(() => {
    const currentIds = documentRef.current.segments.map(
      (segment) => segment.ref.entry.id,
    );
    const targetIds = orderedEntries.map((ref) => ref.entry.id);
    const currentSet = new Set(currentIds);
    const targetSet = new Set(targetIds);
    const sharedCurrent = currentIds.filter((id) => targetSet.has(id));
    const sharedTarget = targetIds.filter((id) => currentSet.has(id));
    const added = orderedEntries.filter(
      (ref) => !currentSet.has(ref.entry.id),
    );
    const removed = currentIds.some((id) => !targetSet.has(id));
    const reordered =
      sharedCurrent.join('\u0000') !== sharedTarget.join('\u0000');

    if (added.length === 0 && !removed && !reordered) {
      syncEntries(orderedEntries);
      return;
    }
    if (removed || reordered) {
      syncEntries(orderedEntries);
      return;
    }
    const firstTargetIndex = targetIds.findIndex((id) => currentSet.has(id));
    let lastTargetIndex = -1;
    for (let index = targetIds.length - 1; index >= 0; index -= 1) {
      const id = targetIds[index];
      if (id !== undefined && currentSet.has(id)) {
        lastTargetIndex = index;
        break;
      }
    }
    const addedBefore = orderedEntries.filter(
      (ref, index) =>
        !currentSet.has(ref.entry.id) && index < firstTargetIndex,
    );
    const addedAfter = orderedEntries.filter(
      (ref, index) =>
        !currentSet.has(ref.entry.id) && index > lastTargetIndex,
    );
    if (addedBefore.length === added.length) {
      insertOlder(addedBefore);
      return;
    }
    if (addedAfter.length === added.length) {
      appendEntries(addedAfter);
      return;
    }
    syncEntries(orderedEntries);
  }, [appendEntries, insertOlder, orderedEntries, syncEntries]);

  useEffect(() => {
    mounted.current = true;
    const saveOnPageHide = (): void => {
      void flush();
    };
    const saveWhenHidden = (): void => {
      if (globalThis.document.visibilityState === 'hidden') {
        void flush();
      }
    };
    window.addEventListener('pagehide', saveOnPageHide);
    globalThis.document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', saveOnPageHide);
      globalThis.document.removeEventListener(
        'visibilitychange',
        saveWhenHidden,
      );
      void flush();
    };
  }, [flush]);

  return {
    editorRef,
    initialText,
    document,
    saveError,
    handleDocumentChange,
    flush,
    isDirty: () => dirty.current.size > 0,
    insertOlder,
    appendEntries,
    syncEntries,
    contentOf: (target: JournalEntryRef): string | null => {
      const text = editorRef.current?.text();
      const segment = documentRef.current.segments.find(
        ({ ref }) => ref.entry.id === target.entry.id,
      );
      if (text === undefined || segment === undefined) {
        return null;
      }
      return text.slice(segment.from, segment.to);
    },
    segmentAt,
    textIn,
    revealEntry,
  };
};
