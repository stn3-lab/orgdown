import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildWorkspaceArchive, type WorkspaceArchiveFile } from './workspace-archive';

/**
 * Reads an archive back the way a reader does, not the way the writer wrote it.
 *
 * @param archive - The bytes {@link buildWorkspaceArchive} produced.
 * @returns The files, by path.
 */
const unzip = (archive: Uint8Array): Map<string, Uint8Array> => {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const files = new Map<string, Uint8Array>();
  let at = 0;

  while (at < archive.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const compressed = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(archive.subarray(at + 30, at + 30 + nameLength));
    const start = at + 30 + nameLength + extraLength;
    const payload = archive.subarray(start, start + compressed);
    files.set(name, method === 8 ? new Uint8Array(inflateRawSync(payload)) : Uint8Array.from(payload));
    at = start + compressed;
  }

  return files;
};

const file = (path: string, text: string): WorkspaceArchiveFile => ({
  path,
  bytes: new TextEncoder().encode(text),
});

describe('a workspace as an archive', () => {
  it('keeps each file at the path it has in the workspace', async () => {
    /*
     * `ADR-0180`: unpacking has to give a workspace back — the buckets
     * (`ADR-0007`), the notes directory, the attachments a note points at. A
     * flat list of rendered documents loses the structure everything else here
     * is built on.
     */
    const archive = await buildWorkspaceArchive([
      file('notes/间隔重复.org', '#+TITLE: 间隔重复\n'),
      file('journal/2026/2026-09-14.org', '#+TITLE: 2026-09-14\n'),
      file('journal/attachments/note.txt', 'a file a note points at'),
    ]);

    expect([...unzip(archive).keys()]).toEqual([
      'journal/2026/2026-09-14.org',
      'journal/attachments/note.txt',
      'notes/间隔重复.org',
    ]);
  });

  it('carries the bytes, not a rendering of them', async () => {
    const bytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);

    const files = unzip(await buildWorkspaceArchive([{ path: 'journal/attachments/a.png', bytes }]));

    expect(files.get('journal/attachments/a.png')).toEqual(bytes);
  });

  it('is deterministic, so two exports of an unchanged workspace match', async () => {
    // The carrier's enumeration order is not the user's; the archive's is.
    const a = await buildWorkspaceArchive([
      file('journal/b.org', 'b'),
      file('notes/a.org', 'a'),
    ]);
    const b = await buildWorkspaceArchive([
      file('notes/a.org', 'a'),
      file('journal/b.org', 'b'),
    ]);

    expect(a).toEqual(b);
  });

  it('can nest everything under a folder, for a caller that wants that', async () => {
    const archive = await buildWorkspaceArchive([file('notes/a.org', 'a')], {
      folder: 'workspace',
    });

    expect([...unzip(archive).keys()]).toEqual(['workspace/notes/a.org']);
  });

  it('produces an archive with nothing in it when there is nothing to carry', async () => {
    // Not an error: an empty workspace exports an empty zip, and the caller is
    // the one that decides to say so.
    expect(unzip(await buildWorkspaceArchive([])).size).toBe(0);
  });
});
