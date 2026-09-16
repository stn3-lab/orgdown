import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, zipEntries, type ZipEntry } from './zip';

/**
 * Reads an archive back.
 *
 * A writer tested against itself would agree with its own mistakes, so this
 * walks the local headers the way a reader does and inflates through `zlib` —
 * an implementation that has never seen this code.
 *
 * @param archive - The bytes {@link zipEntries} produced.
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

    files.set(
      name,
      method === 8 ? new Uint8Array(inflateRawSync(payload)) : Uint8Array.from(payload),
    );
    at = start + compressed;
  }

  return files;
};

const text = (bytes: Uint8Array | undefined): string =>
  bytes === undefined ? '' : new TextDecoder().decode(bytes);

const entry = (path: string, body: string): ZipEntry => ({
  path,
  bytes: new TextEncoder().encode(body),
});

describe('zipEntries', () => {
  it('round-trips the files it was given', async () => {
    const archive = await zipEntries([entry('a.txt', '甲'), entry('dir/b.txt', '乙')]);
    const files = unzip(archive);

    expect([...files.keys()]).toEqual(['a.txt', 'dir/b.txt']);
    expect(text(files.get('a.txt'))).toBe('甲');
    expect(text(files.get('dir/b.txt'))).toBe('乙');
  });

  it('keeps binary parts byte for byte', async () => {
    const bytes = Uint8Array.from({ length: 512 }, (_, index) => (index * 7) % 256);

    const files = unzip(await zipEntries([{ path: 'media/image.png', bytes }]));

    expect(files.get('media/image.png')).toEqual(bytes);
  });

  it('is deterministic, so the same parts produce the same archive', async () => {
    /*
     * A zip has no timezone and no reason to carry a clock: an export that
     * differed by whoever ran it could not be compared, and this is the only
     * field that would have made it differ.
     */
    const parts = [entry('a.txt', '甲'), entry('b/c.txt', '乙')];

    const first = await zipEntries(parts);
    const second = await zipEntries(parts);

    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it('checksums each entry with CRC-32', async () => {
    const archive = await zipEntries([entry('a.txt', 'hello')]);

    // `hello` is the canonical CRC-32 example.
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
    expect(new DataView(archive.buffer).getUint32(14, true)).toBe(0x3610a686);
  });

  it('stores what it cannot compress', async () => {
    // Compression is an offer, not a promise: a stored entry is still an entry.
    const archive = await zipEntries([entry('a.txt', 'x')], false);

    expect(new DataView(archive.buffer).getUint16(8, true)).toBe(0);
    expect(text(unzip(archive).get('a.txt'))).toBe('x');
  });

  it('writes an empty archive', async () => {
    expect(await zipEntries([])).toHaveLength(22);
  });
});
