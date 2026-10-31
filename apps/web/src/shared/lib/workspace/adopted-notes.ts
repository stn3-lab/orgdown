/**
 * A carrier that also reads a workspace kept in another program (`ADR-0293`).
 *
 * Every path in this product is built as `notes/<slug>.org` (`notePath`), and
 * every one of them goes through the storage port — the editor, the version
 * history, the journal's index of notes, `#+INCLUDE`, the export. Teaching each
 * of those about a second layout would be a rule remembered in fifteen places.
 *
 * So the layout is applied once, **around the port**: a workspace adopted from
 * an existing Org folder answers `notes/<slug>.org` for a file that really
 * lives at `books/linux.org`, and writes it back where it was. Everything that
 * already speaks `notes/` keeps working, and no file is moved.
 *
 * The decision of *whether* to adopt is core's (`noteCatalog`); this module only
 * carries it. A workspace with notes of its own in `notes/` is passed through
 * untouched.
 */

import { NOTE_DIRECTORY, NOTE_EXTENSION, noteCatalog, type NoteCatalog } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';

/**
 * Wraps a carrier so an adopted workspace reads as if it had a notes folder.
 *
 * The catalog is read from the whole workspace on the first question and again
 * whenever somebody lists the notes, because that is the moment the answer can
 * have changed — a file added in Emacs, a note deleted in the file manager. The
 * paths in between are answered from the last catalog, which is what makes the
 * wrapper cheap: saving a note does not walk the folder again.
 *
 * @param storage - Carrier to wrap.
 * @returns The same carrier, with adopted notes addressed as notes.
 */
export const withAdoptedNotes = (storage: StoragePort): StoragePort => {
  /** The layout as last read, or `null` before the first question. */
  let catalog: NoteCatalog | null = null;
  /** A read in flight, so two callers cost one listing. */
  let loading: Promise<NoteCatalog> | null = null;

  const current = async (): Promise<NoteCatalog> => {
    if (catalog !== null) {
      return catalog;
    }
    loading ??= storage
      .list()
      .then((listing) => {
        catalog = noteCatalog(listing);
        return catalog;
      })
      .finally(() => {
        loading = null;
      });
    return loading;
  };

  /**
   * Where a `notes/` path really lives.
   *
   * A path that is not a note — the journal, the snapshots, the settings — is
   * its own answer and is not even looked at. So is a nested path: adoption
   * names every note by its file name, so `notes/a/b.org` is not a file this
   * wrapper would ever answer for, and passing it through keeps it as the
   * unreadable file it already was.
   */
  const realOf = async (path: string): Promise<string> => {
    if (!path.startsWith(`${NOTE_DIRECTORY}/`)) {
      return path;
    }
    const inner = path.slice(NOTE_DIRECTORY.length + 1);
    if (inner.includes('/') || !inner.endsWith(NOTE_EXTENSION)) {
      return path;
    }
    const notes = await current();
    if (notes.root !== 'workspace') {
      return path;
    }
    const slug = inner.slice(0, -NOTE_EXTENSION.length);
    // A note this workspace does not have yet is a file at the root: that is
    // where a note created here is written, so creating one does not leave an
    // empty `notes/` behind and does not flip the layout under the user.
    return notes.bySlug.get(slug) ?? inner;
  };

  const wrapped: StoragePort = {
    ...storage,
    list: async (directory) => {
      if (directory !== NOTE_DIRECTORY) {
        return storage.list(directory);
      }
      catalog = noteCatalog(await storage.list());
      return catalog.listing;
    },
    readText: async (path) => storage.readText(await realOf(path)),
    writeText: async (path, text) => storage.writeText(await realOf(path), text),
    readBytes: async (path) => storage.readBytes(await realOf(path)),
    writeBytes: async (path, blob) => storage.writeBytes(await realOf(path), blob),
    remove: async (path) => storage.remove(await realOf(path)),
  };

  /*
   * Only a carrier that can answer keeps the question: a port without this
   * method must not grow one that invents times (`ADR-0020`).
   */
  const modifiedAt = storage.modifiedAt;
  if (modifiedAt !== undefined) {
    wrapped.modifiedAt = async (path) => modifiedAt(await realOf(path));
  }

  return wrapped;
};
