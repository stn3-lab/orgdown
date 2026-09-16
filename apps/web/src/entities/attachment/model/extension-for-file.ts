/**
 * Chooses the extension a stored attachment gets.
 *
 * A pasted screenshot usually arrives with a usable name (`Screenshot.png`) and
 * a media type; the two can disagree, and the name can be something useless
 * like `blob`. The name wins when it looks like a plain extension, because that
 * is what the user saw when they copied it, and the media type is the fallback
 * that keeps the file openable when the name says nothing.
 */

/** Extensions we are willing to derive from a media type. */
const EXTENSION_BY_MEDIA_TYPE: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/webm': 'webm',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

/** Extractable from a file name or a media type. */
export interface FileLike {
  readonly name?: string;
  readonly type?: string;
}

/**
 * Works out the extension to store a file under.
 * @param file - File name and media type, as the clipboard reports them.
 * @returns A lower-case extension without a dot; `bin` when nothing is known.
 */
export const extensionForFile = (file: FileLike): string => {
  const name = file.name ?? '';
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const fromName = name.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9]{1,8}$/.test(fromName)) {
      return fromName;
    }
  }

  const type = (file.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  return EXTENSION_BY_MEDIA_TYPE[type] ?? 'bin';
};
