/**
 * Reading a zip the way a reader does (`ADR-0180`, `ADR-0191`).
 *
 * Not through the system's `unzip`: on macOS that one prints names in the
 * terminal's encoding, so 「间隔重复」 comes back as replacement characters and a
 * probe would be measuring the tool rather than the archive. The names in this
 * format are UTF-8 and say so (bit 11), so this walks the headers itself — and
 * it is one reader, because two probes that each wrote their own would be two
 * answers to "what is in this file".
 */

import { inflateRawSync } from 'node:zlib';

/**
 * Every file in an archive, by path.
 *
 * @param archive - The archive's bytes.
 * @returns Each entry's contents.
 */
export const entriesOf = (archive) => {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const files = new Map();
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
