/**
 * A tiny zip writer, for the tests that need an archive to read.
 *
 * The reader is graded by **node's own `zlib`**, not by our writer
 * (`@orgdown/orgdown-export` writes the real ones, and a reader tested against
 * its sibling's writer would agree with its sibling's mistakes). This builds the
 * smallest archive that is a real one: local headers, deflated or stored parts,
 * a central directory and an end record.
 *
 * It lives beside the reader rather than in a `__tests__` folder because the
 * two files that need it are tests, and a test that cannot build its own
 * fixture is a test that cannot be read on its own.
 */

import { deflateRawSync } from 'node:zlib';

/** One file to put in the fixture archive. */
export interface FixtureFile {
  readonly path: string;
  /** Text contents; ignored when `bytes` is given. */
  readonly text?: string;
  /** Binary contents. */
  readonly bytes?: Uint8Array;
  /** Keep the bytes as they are rather than deflating them. */
  readonly store?: boolean;
}

/**
 * Builds an archive.
 *
 * @param files - The files to pack.
 * @returns The archive's bytes.
 */
export const archiveOf = (files: readonly FixtureFile[]): Uint8Array => {
  const chunks: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  const u16 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff];
  const u32 = (value: number): number[] => [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
  let offset = 0;

  for (const file of files) {
    const name = new TextEncoder().encode(file.path);
    const raw = file.bytes ?? new TextEncoder().encode(file.text ?? '');
    const stored = file.store === true;
    const payload = stored ? raw : new Uint8Array(deflateRawSync(raw));

    chunks.push(
      Uint8Array.from([
        ...u32(0x04034b50),
        ...u16(20),
        ...u16(0x0800),
        ...u16(stored ? 0 : 8),
        ...u16(0),
        ...u16(0x21),
        ...u32(0),
        ...u32(payload.length),
        ...u32(raw.length),
        ...u16(name.length),
        ...u16(0),
      ]),
      name,
      payload,
    );
    directory.push(
      Uint8Array.from([
        ...u32(0x02014b50),
        ...u16(20),
        ...u16(20),
        ...u16(0x0800),
        ...u16(stored ? 0 : 8),
        ...u16(0),
        ...u16(0x21),
        ...u32(0),
        ...u32(payload.length),
        ...u32(raw.length),
        ...u16(name.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
      ]),
      name,
    );
    offset += 30 + name.length + payload.length;
  }

  const central = directory.reduce((sum, chunk) => sum + chunk.length, 0);
  return Uint8Array.from([
    ...chunks.flatMap((chunk) => [...chunk]),
    ...directory.flatMap((chunk) => [...chunk]),
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(files.length),
    ...u16(files.length),
    ...u32(central),
    ...u32(offset),
    ...u16(0),
  ]);
};
