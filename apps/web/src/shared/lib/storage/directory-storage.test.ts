import { describe, expect, it } from 'vitest';
import {
  createDirectoryStorage,
  type DirectoryHandleLike,
} from './directory-storage';

/** A file in the fake directory tree. */
interface FakeFile {
  readonly name: string;
  contents: string | Blob;
  /** Media type, as `getFile()` reports it. */
  type: string;
  /** Modification time, as `getFile()` reports it. */
  lastModified?: number;
}

/** A directory handle backed by maps, with the real API's rules. */
interface FakeDirectory extends DirectoryHandleLike {
  readonly files: Map<string, FakeFile>;
  readonly directories: Map<string, FakeDirectory>;
}

const notFound = (message: string): DOMException =>
  new DOMException(message, 'NotFoundError');

/**
 * Rejects what the real File System Access API rejects.
 *
 * `getFileHandle` and `getDirectoryHandle` take a single *name*; a caller that
 * passes a path gets a `TypeError`, not a file. Mimicking that here is the
 * whole point of the fake: it is the mistake that would otherwise only appear
 * on a user's real folder.
 */
const assertPlainName = (name: string): void => {
  if (name === '' || name.includes('/') || name.includes('\\')) {
    throw new TypeError(`Name is not allowed to contain path separators: "${name}"`);
  }
};

const createFakeDirectory = (name: string): FakeDirectory => {
  const files = new Map<string, FakeFile>();
  const directories = new Map<string, FakeDirectory>();

  return {
    name,
    files,
    directories,
    getFileHandle: async (fileName, options) => {
      assertPlainName(fileName);
      const existing = files.get(fileName);
      if (existing !== undefined) {
        return fileHandle(existing);
      }
      if (options?.create !== true) {
        throw notFound(`"${fileName}" does not exist in "${name}".`);
      }
      const created: FakeFile = { name: fileName, contents: '', type: 'text/plain' };
      files.set(fileName, created);
      return fileHandle(created);
    },
    getDirectoryHandle: async (directoryName, options) => {
      assertPlainName(directoryName);
      const existing = directories.get(directoryName);
      if (existing !== undefined) {
        return existing;
      }
      if (options?.create !== true) {
        throw notFound(`"${directoryName}" does not exist in "${name}".`);
      }
      const created = createFakeDirectory(directoryName);
      directories.set(directoryName, created);
      return created;
    },
    removeEntry: async (entryName) => {
      assertPlainName(entryName);
      if (files.delete(entryName) || directories.delete(entryName)) {
        return;
      }
      throw notFound(`"${entryName}" does not exist in "${name}".`);
    },
    values: async function* () {
      for (const file of files.values()) {
        yield { name: file.name, kind: 'file' as const };
      }
      for (const directory of directories.values()) {
        yield { name: directory.name, kind: 'directory' as const };
      }
    },
  };
};

/**
 * Builds the file a handle hands back.
 *
 * jsdom's `Blob` has no `text()`, which a real one does; the fake supplies it
 * rather than the production code working around a gap that only exists in
 * tests.
 */
const asBlob = (file: FakeFile): Blob =>
  Object.assign(new Blob([file.contents], { type: file.type }), {
    text: async () => (typeof file.contents === 'string' ? file.contents : ''),
    lastModified: file.lastModified ?? 0,
  });

/** Wraps a stored file the way a file handle does. */
const fileHandle = (file: FakeFile) => ({
  getFile: async () => asBlob(file),
  createWritable: async () => {
    const chunks: (string | Blob)[] = [];
    return {
      write: async (data: string | Blob) => {
        chunks.push(data);
      },
      close: async () => {
        file.contents = chunks.length === 1 ? (chunks[0] as string | Blob) : new Blob(chunks);
        file.type = file.contents instanceof Blob ? file.contents.type : 'text/plain';
      },
    };
  },
});

describe('createDirectoryStorage', () => {
  it('writes and reads a path that is several directories deep', async () => {
    const root = createFakeDirectory('notes');
    const storage = createDirectoryStorage(root);

    await storage.writeText('journal/2026/2026-09-14.org', '#+TITLE: 2026-09-14\n');

    await expect(storage.readText('journal/2026/2026-09-14.org')).resolves.toContain(
      '#+TITLE: 2026-09-14',
    );
    expect(root.directories.get('journal')?.directories.get('2026')?.files.size).toBe(1);
  });

  it('stores attachments as bytes and hands them back as a blob', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));
    const image = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });

    await storage.writeBytes('journal/attachments/a.png', image);

    const read = await storage.readBytes('journal/attachments/a.png');
    expect(read?.size).toBe(3);
    expect(read?.type).toBe('image/png');
  });

  it('treats a missing file, and a missing directory, as absent rather than broken', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));

    await expect(storage.readText('journal/2026/2026-09-14.org')).resolves.toBeNull();
    await expect(storage.readBytes('journal/attachments/nothing.png')).resolves.toBeNull();
  });

  it('deletes a nested file, and shrugs at one that is already gone', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));
    await storage.writeText('journal/2026/2026-09-14.org', 'x');

    await storage.remove('journal/2026/2026-09-14.org');
    await expect(storage.readText('journal/2026/2026-09-14.org')).resolves.toBeNull();
    await expect(storage.remove('journal/2026/2026-09-14.org')).resolves.toBeUndefined();
  });

  it('lists every file below the root, sorted', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));
    await storage.writeText('journal/2026/2026-09-14.org', 'a');
    await storage.writeText('notes/plain.org', 'b');

    await expect(storage.list()).resolves.toEqual([
      'journal/2026/2026-09-14.org',
      'notes/plain.org',
    ]);
    await expect(storage.list('journal')).resolves.toEqual(['journal/2026/2026-09-14.org']);
  });

  it('refuses to leave the workspace', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));

    await expect(storage.writeText('../outside.org', 'x')).rejects.toThrow();
    await expect(storage.readText('/etc/passwd')).rejects.toThrow();
  });
});

describe('fingerprint', () => {
  /*
   * The File System Access API has no change event, so the only way the app can
   * notice an edit made in another program is to compare stamps (`F-DP-005`).
   */
  it('changes when a text file is edited outside the application', async () => {
    const root = createFakeDirectory('workspace');
    await root.getFileHandle('reading.org', { create: true });
    const file = root.files.get('reading.org');
    if (file === undefined) {
      throw new Error('Fixture file must exist.');
    }
    file.lastModified = 1_000;
    const storage = createDirectoryStorage(root);
    const before = await storage.fingerprint?.();

    // Another program writes it: same name, new stamp, and the app did not touch
    // its own change counter.
    file.contents = 'edited in Emacs';
    file.lastModified = 2_000;

    await expect(storage.fingerprint?.()).resolves.not.toBe(before);
  });

  it('is stable while nothing changes', async () => {
    const root = createFakeDirectory('workspace');
    await createDirectoryStorage(root).writeText('notes/reading.org', 'body');
    const storage = createDirectoryStorage(root);

    await expect(storage.fingerprint?.()).resolves.toBe(await storage.fingerprint?.());
  });

  it('ignores files that are not text', async () => {
    const root = createFakeDirectory('workspace');
    const storage = createDirectoryStorage(root);
    await storage.writeText('journal/2026/2026-09-14.org', 'an entry');
    const before = await storage.fingerprint?.();

    /*
     * An attachment dropped in from outside still needs a reload: stamping a
     * folder of screenshots on every poll would cost more than it is worth.
     */
    await storage.writeBytes('journal/attachments/shot.png', new Blob([new Uint8Array([1, 2])]));

    await expect(storage.fingerprint?.()).resolves.toBe(before);
  });

  it('leaves the application’s own directory out', async () => {
    /*
     * Settings and version snapshots are written by this application on every
     * save; stamping them made each save look like somebody else's edit
     * (`ADR-0294`).
     */
    const root = createFakeDirectory('workspace');
    const storage = createDirectoryStorage(root);
    await storage.writeText('notes/reading.org', 'body');
    const before = await storage.fingerprint?.();

    await storage.writeText('.orgdown/config.json', '{"version":1}');
    await storage.writeText('.orgdown/history/notes/reading.org/2026-10-31T000000Z.org', 'old');

    await expect(storage.fingerprint?.()).resolves.toBe(before);

    // The text somebody actually writes is still stamped.
    await storage.writeText('notes/reading.org', 'body, edited');
    await expect(storage.fingerprint?.()).resolves.not.toBe(before);
  });
});

describe('modifiedAt', () => {
  it('answers with the time the file system reports', async () => {
    const root = createFakeDirectory('notes');
    const storage = createDirectoryStorage(root);
    await storage.writeText('notes/reading.org', 'body');
    // Whatever the platform stamped it with — including an edit made by another
    // program, which is the point of asking the file rather than our clock.
    const file = root.directories.get('notes')?.files.get('reading.org');
    if (file !== undefined) {
      file.lastModified = 1_700_000_000_000;
    }

    await expect(storage.modifiedAt?.('notes/reading.org')).resolves.toBe(1_700_000_000_000);
  });

  it('answers nothing for a file it cannot read', async () => {
    const storage = createDirectoryStorage(createFakeDirectory('notes'));

    await expect(storage.modifiedAt?.('notes/missing.org')).resolves.toBeNull();
  });
});
