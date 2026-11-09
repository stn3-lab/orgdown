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
 * The decision of which files form the catalog is core's (`noteCatalog`); this
 * module only carries it. A workspace with notes of its own in `notes/` keeps
 * those addresses and may also carry adopted Org files from elsewhere.
 */

import {
  NOTE_DIRECTORY,
  NOTE_EXTENSION,
  noteBundlePath,
  noteCatalog,
  type NoteCatalog,
} from '@orgdown/orgdown-core';
import {
  resolveWorkspacePath,
  type StoragePort,
} from '@/shared/lib/storage';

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

    const notes = await current();
    const inner = path.slice(NOTE_DIRECTORY.length + 1);

    /*
     * Assets and references are addressed through a stable note id. A bundle
     * document lives at `<bundle>/<id>.org`, so both side directories resolve
     * beside that file without each caller knowing the dated folder.
     */
    const scoped = /^([^/]+)\/(assets|references)\/(.+)$/u.exec(inner);
    if (scoped !== null) {
      const [, id, directory, rest] = scoped;
      const documentPath = notes.bySlug.get(id ?? '') ?? noteBundlePath(id ?? '');
      if (documentPath !== null) {
        const file = documentPath.slice(documentPath.lastIndexOf('/') + 1);
        const parent = documentPath.slice(0, documentPath.lastIndexOf('/'));
        const parentName = parent.slice(parent.lastIndexOf('/') + 1);
        /*
         * A stable note already lives in a directory named for its id, so its
         * side folders belong beside the document. A legacy flat note has no
         * such directory: give it a sibling directory named after the note
         * (`notes/reading/assets`) instead of dropping every note's files into
         * one shared `notes/assets` folder.
         */
        const root =
          file === `${id ?? ''}${NOTE_EXTENSION}` && parentName === id
            ? parent
            : documentPath.slice(0, -NOTE_EXTENSION.length);
        return `${root}/${directory}/${rest}`;
      }
    }

    if (inner.includes('/') || !inner.endsWith(NOTE_EXTENSION)) {
      return path;
    }
    const slug = inner.slice(0, -NOTE_EXTENSION.length);
    const existing = notes.bySlug.get(slug);
    if (existing !== undefined) {
      return existing;
    }

    /*
     * A new stable id creates a bundle. A legacy slug in an adopted workspace
     * still writes where it did before, at the root, so opening such a folder
     * does not silently introduce an application-owned layout.
     */
    return noteBundlePath(slug) ?? (notes.root === 'workspace' ? inner : path);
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
    resolvePath: async (path, relativeTo) =>
      resolveWorkspacePath(
        path,
        relativeTo === undefined ? undefined : await realOf(relativeTo),
      ),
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
