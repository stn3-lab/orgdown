/**
 * Writing a ZIP archive (`F-DP-006` US-DP-006.3).
 *
 * A `.docx` is a zip of XML parts, and so is an `.epub`; there is no way to
 * write either without one. This is the smallest archive writer that produces a
 * file other programs accept, with three properties the exports need:
 *
 * * **deterministic** — the same parts produce the same bytes, so a test can
 *   compare archives and a user can diff two exports of an unchanged vault;
 *   timestamps are fixed rather than taken from the clock;
 * * **no dependency** — the compression is the platform's own
 *   (`CompressionStream('deflate-raw')`), and when a platform has none the entry
 *   is stored instead, which the format allows;
 * * **nothing clever** — entries are written in order, without directory
 *   entries, which readers synthesize from the paths themselves.
 */

/** One file in an archive. */
export interface ZipEntry {
  /** Path inside the archive, with `/` separators. */
  readonly path: string;
  /** The file's bytes. */
  readonly bytes: Uint8Array;
  /**
   * Keep these bytes as they are, whatever the encoder would do with them.
   *
   * One format has a rule about it: an EPUB's `mimetype` entry **must** be the
   * first entry and **must not** be compressed, so a reader can tell what the
   * file is by looking at the first bytes.
   */
  readonly store?: boolean | undefined;
}

/**
 * The DOS timestamp every entry carries: 1980-01-01 00:00.
 *
 * A zip has no timezone, so a real clock would make the same export differ by
 * whoever ran it. Nothing reads this field to show a date — an exported document
 * says its own date — and determinism is worth more here than the field.
 */
const DOS_DATE = 0x0021;
const DOS_TIME = 0;

/** Bit 11: the file name is UTF-8, which every path here may be. */
const FLAG_UTF8 = 0x0800;

/** The two ways an entry's bytes can be kept. */
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

/** CRC-32, the checksum a zip entry carries. */
const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

/**
 * @param bytes - Data to checksum.
 * @returns The CRC-32 of the data.
 */
export const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] as number);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

/** A buffer that grows as it is written to. */
interface Writer {
  readonly bytes: (next: Uint8Array | readonly number[]) => void;
  readonly u16: (value: number) => void;
  readonly u32: (value: number) => void;
  readonly result: () => Uint8Array;
}

/** @returns A writer over an empty buffer. */
const createWriter = (): Writer => {
  let buffer = new Uint8Array(1024);
  let length = 0;

  const ensure = (extra: number): void => {
    if (length + extra <= buffer.length) {
      return;
    }
    let next = buffer.length * 2;
    while (next < length + extra) {
      next *= 2;
    }
    const grown = new Uint8Array(next);
    grown.set(buffer.subarray(0, length));
    buffer = grown;
  };

  const bytes = (next: Uint8Array | readonly number[]): void => {
    const chunk = next instanceof Uint8Array ? next : Uint8Array.from(next);
    ensure(chunk.length);
    buffer.set(chunk, length);
    length += chunk.length;
  };

  return {
    bytes,
    u16: (value) => {
      bytes([value & 0xff, (value >>> 8) & 0xff]);
    },
    u32: (value) => {
      bytes([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
    },
    result: () => buffer.slice(0, length),
  };
};

/**
 * The encoder, when the platform has one.
 *
 * Written against the streams themselves rather than against `Blob` and
 * `Response`: this package is compiled for the browser *and* for the node
 * programs that share it, and the two disagree about which globals exist. A
 * `CompressionStream` is a transform, so writing to it and reading what comes
 * out is the whole job.
 */
const compressor = (): ((bytes: Uint8Array) => Promise<Uint8Array>) | null => {
  const Ctor = (globalThis as { CompressionStream?: unknown }).CompressionStream;
  if (typeof Ctor !== 'function') {
    return null;
  }
  return async (bytes: Uint8Array): Promise<Uint8Array> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stream = new (Ctor as any)('deflate-raw') as TransformStream<
      Uint8Array,
      Uint8Array
    >;
    const writer = stream.writable.getWriter();
    const read = (async (): Promise<Uint8Array[]> => {
      const chunks: Uint8Array[] = [];
      const reader = stream.readable.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done === true) {
          break;
        }
        chunks.push(value);
      }
      return chunks;
    })();

    void writer.write(bytes);
    void writer.close();

    const chunks = await read;
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const packed = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      packed.set(chunk, at);
      at += chunk.length;
    }
    return packed;
  };
};

/** UTF-8 bytes of a path. */
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/**
 * Packs files into a zip.
 *
 * @param entries - The files, in the order they should appear.
 * @param compress - Whether to deflate; `true` uses the platform's encoder and
 *   falls back to storing the bytes when there is none or when it refuses them.
 * @returns The archive.
 */
export const zipEntries = async (
  entries: readonly ZipEntry[],
  compress = true,
): Promise<Uint8Array> => {
  const deflate = compress ? compressor() : null;
  const file = createWriter();
  const directory = createWriter();
  /** Where each entry's local header begins. */
  let offset = 0;

  for (const entry of entries) {
    const name = encode(entry.path);
    const crc = crc32(entry.bytes);
    let method = METHOD_STORE;
    let payload = entry.bytes;

    if (deflate !== null && entry.store !== true) {
      try {
        const packed = await deflate(entry.bytes);
        /*
         * Only when it helps. A deflated stream larger than its input is a
         * correctly stored entry nobody wanted.
         */
        if (packed.length < entry.bytes.length) {
          method = METHOD_DEFLATE;
          payload = packed;
        }
      } catch {
        // An encoder that cannot handle these bytes is not a reason to fail an
        // export: the format has always allowed storing them.
      }
    }

    file.u32(0x04034b50);
    file.u16(20);
    file.u16(FLAG_UTF8);
    file.u16(method);
    file.u16(DOS_TIME);
    file.u16(DOS_DATE);
    file.u32(crc);
    file.u32(payload.length);
    file.u32(entry.bytes.length);
    file.u16(name.length);
    file.u16(0);
    file.bytes(name);
    file.bytes(payload);

    directory.u32(0x02014b50);
    directory.u16(20);
    directory.u16(20);
    directory.u16(FLAG_UTF8);
    directory.u16(method);
    directory.u16(DOS_TIME);
    directory.u16(DOS_DATE);
    directory.u32(crc);
    directory.u32(payload.length);
    directory.u32(entry.bytes.length);
    directory.u16(name.length);
    directory.u16(0);
    directory.u16(0);
    directory.u16(0);
    directory.u16(0);
    directory.u32(0);
    directory.u32(offset);
    directory.bytes(name);

    offset += 30 + name.length + payload.length;
  }

  const central = directory.result();
  const archive = createWriter();
  archive.bytes(file.result());
  archive.bytes(central);
  archive.u32(0x06054b50);
  archive.u16(0);
  archive.u16(0);
  archive.u16(entries.length);
  archive.u16(entries.length);
  archive.u32(central.length);
  archive.u32(offset);
  archive.u16(0);

  return archive.result();
};
