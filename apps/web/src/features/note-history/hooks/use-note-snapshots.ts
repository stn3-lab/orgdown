import { useEffect, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  notePath,
  parseNoteFile,
  parseVersionMark,
  snapshotDirectory,
  snapshotPath,
  snapshotTimes,
  versionMarkOf,
  type VersionMark,
} from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';

/** One version of a note, as the interface shows it. */
export interface NoteSnapshot {
  /** Milliseconds since the epoch. */
  readonly at: number;
  /**
   * The note's own text at that moment.
   *
   * A snapshot is the **file** as it stood — that is what makes it a version of
   * the document rather than a rendering of one — and what a note *is* to its
   * writer is the part below the header: the title and the status have controls
   * of their own, and comparing them against the editor's text would put the
   * same `#+TITLE:` line in every diff and write it into the body on restore.
   */
  readonly body: string;
  /**
   * The name the author gave it, or `null` for a version nobody named.
   *
   * Read from the sidecar beside the snapshot (`F-OE-012` US-OE-012.1): the
   * version itself is the document as it stood, and nothing is written into it.
   */
  readonly mark: VersionMark | null;
}

/** The versions of one note (`F-OE-012`). */
export interface NoteHistory {
  /** Newest first; `null` until they have been read. */
  readonly snapshots: readonly NoteSnapshot[] | null;
  /** Reads them again — after a save, or after the file changed elsewhere. */
  readonly refresh: () => void;
}

/**
 * Reads what a note used to be.
 *
 * The versions are files beside the workspace (`ADR-0022`), so reading them is
 * reading the carrier — the same port, the same paths, and nothing kept in step
 * with the note itself. A version that cannot be read is left out rather than
 * shown as an empty one.
 *
 * Read only while the panel is open: a list and its files are cheap, but not so
 * cheap that a page should read them every time any file in the workspace is
 * saved.
 *
 * @param slug - Note to look at.
 * @param isOpen - Whether anybody is looking.
 * @returns The versions, newest first.
 */
export const useNoteSnapshots = (slug: string, isOpen: boolean): NoteHistory => {
  const { storage } = useWorkspace();
  const [snapshots, setSnapshots] = useState<readonly NoteSnapshot[] | null>(null);

  const refresh = useMemoizedFn(async (): Promise<void> => {
    const path = notePath(slug);
    try {
      const paths = await storage.list(snapshotDirectory(path));
      // Newest first: what a person reaches for is almost always the recent
      // past, and the list is read from the top.
      const times = [...snapshotTimes(paths, path)].reverse();
      const read = await Promise.all(
        times.map(async (at: number): Promise<NoteSnapshot | null> => {
          const snapshot = snapshotPath(path, at);
          const [text, mark] = await Promise.all([
            storage.readText(snapshot),
            storage.readText(versionMarkOf(snapshot)).catch(() => null),
          ]);
          const note = text === null ? null : parseNoteFile(path, text);
          return note === null ? null : { at, body: note.body, mark: parseVersionMark(mark) };
        }),
      );
      setSnapshots(
        read.flatMap((version: NoteSnapshot | null) => (version === null ? [] : [version])),
      );
    } catch {
      // A workspace whose history cannot be read has no history to show, which
      // is a smaller problem than a page that will not open.
      setSnapshots([]);
    }
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    void refresh();
  }, [isOpen, refresh]);

  return { snapshots, refresh: () => void refresh() };
};
