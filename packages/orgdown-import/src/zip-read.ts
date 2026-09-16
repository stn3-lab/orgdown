/**
 * Reading a ZIP archive (`F-DP-006` US1 AC7).
 *
 * A `.docx` is a zip of XML parts, and the only way to read one is to open the
 * archive. The writer lives in `@orgdown/orgdown-export` (`ADR-0085`); this is
 * its other half, in the package that reads other people's formats, because a
 * reader and a writer that share code share their bugs as well as their shape.
 *
 * It reads the **central directory**, not the local headers, and a real Word
 * file is why: several writers (LibreOffice among them) leave the sizes out of
 * the local header and put them in a data descriptor *after* the entry's bytes,
 * so a reader that trusted the local header inflates an empty slice and reports
 * "compressed input was truncated". The directory always carries the real
 * sizes, and every reader uses it.
 *
 * What it still does not: directories (a reader synthesizes them), encryption
 * (a lock we cannot open is not a note), and zip64 (a document that large is
 * not something a person wrote).
 */

/** One entry of an archive. */
export interface ReadZipEntry {
  /** Path inside the archive, with `/` separators. */
  readonly path: string;
  /** The file's bytes, decompressed. */
  readonly bytes: Uint8Array;
}

/** The one way a zip entry's bytes are ever wrapped: deflate. Everything else is stored. */
const METHOD_DEFLATE = 8;

/** The signatures the reader looks for. */
const CENTRAL_HEADER = 0x02014b50;
const END_OF_DIRECTORY = 0x06054b50;

/** Shortest end record there is: the structure without a comment. */
const END_OF_DIRECTORY_BYTES = 22;

/**
 * Inflates a raw deflate stream.
 *
 * The platform's own decoder, written against the streams themselves so this
 * package compiles for the browser and for node alike — the same reason the
 * writer does (`ADR-0085`).
 *
 * @param bytes - Compressed bytes.
 * @returns The decompressed bytes.
 */
const inflate = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const Ctor = (globalThis as { DecompressionStream?: unknown }).DecompressionStream;
  if (typeof Ctor !== 'function') {
    throw new Error('这个环境没有解压器，读不了压缩过的 Office 文件。');
  }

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
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
};

/**
 * Reads every file in an archive.
 *
 * @param archive - The archive's bytes.
 * @returns The parts, by path, in the order the archive holds them.
 */
export const readZipEntries = async (
  archive: Uint8Array,
): Promise<ReadonlyMap<string, Uint8Array>> => {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const entries = new Map<string, Uint8Array>();
  const decoder = new TextDecoder();

  /* The end record is last, and a comment may follow it, so it is found from
     the end: the comment is at most 64 KiB. */
  let end = -1;
  for (
    let at = archive.length - END_OF_DIRECTORY_BYTES;
    at >= 0 && at >= archive.length - END_OF_DIRECTORY_BYTES - 0xffff;
    at -= 1
  ) {
    if (view.getUint32(at, true) === END_OF_DIRECTORY) {
      end = at;
      break;
    }
  }
  if (end === -1) {
    return entries;
  }

  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);

  for (let index = 0; index < count && at + 46 <= archive.length; index += 1) {
    if (view.getUint32(at, true) !== CENTRAL_HEADER) {
      break;
    }
    const method = view.getUint16(at + 10, true);
    const compressed = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    const name = decoder.decode(archive.subarray(at + 46, at + 46 + nameLength));

    /*
     * Where the bytes are is a question for the *local* header: the two may
     * disagree about how long the name and extra fields are, and the local one
     * is what actually sits in front of the data.
     */
    const localName = view.getUint16(localOffset + 26, true);
    const localExtra = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localName + localExtra;
    const payload = archive.subarray(start, start + compressed);

    if (!name.endsWith('/')) {
      entries.set(
        name,
        method === METHOD_DEFLATE ? await inflate(payload) : Uint8Array.from(payload),
      );
    }
    at += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
};

/**
 * Reads one part as text.
 *
 * UTF-8 throughout, because that is what Word writes: the XML declaration says
 * so, and every part this reader wants says it.
 *
 * @param entries - The archive's parts.
 * @param path - The part to read.
 * @returns The part's text, or `null` when it is not there.
 */
export const partAsText = (
  entries: ReadonlyMap<string, Uint8Array>,
  path: string,
): string | null => {
  const bytes = entries.get(path);
  return bytes === undefined ? null : new TextDecoder().decode(bytes);
};
