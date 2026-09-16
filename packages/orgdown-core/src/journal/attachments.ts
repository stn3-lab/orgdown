/**
 * Attachments: the files a note points at (`F-CI-002`, `F-CI-005`).
 *
 * An attached file does not get its own Org syntax. It is an ordinary `file:`
 * link in the text, which is what Emacs writes, what a reader of the file
 * understands without OrgDown, and what survives being opened by another tool.
 * The only thing this module decides is where such a file lives, what it may be
 * called, and which of them the interface knows how to show inline.
 */

/** Directory holding attached files, beside the journal it belongs to. */
export const ATTACHMENTS_DIRECTORY = 'journal/attachments';

/** Extensions the reading surface renders inline, by what it renders them as. */
const MEDIA_EXTENSIONS = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'],
  video: ['mp4', 'm4v', 'mov', 'webm'],
  /*
   * A document rather than a medium, and the one attachment a reader opens
   * *inside* the note (`F-OE-006` US1): a paper is read next to the writing it
   * belongs to, which is the whole reason to keep it in the workspace.
   */
  pdf: ['pdf'],
} as const;

/** What an attachment is shown as, when it is shown at all. */
export type MediaKind = keyof typeof MEDIA_EXTENSIONS;

/**
 * Reads the extension of a path, lower-cased.
 * @param path - Workspace-relative path.
 * @returns The extension without its dot, or an empty string.
 */
const extensionOf = (path: string): string => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1).toLowerCase();
};

/**
 * Reports what an attachment should be rendered as.
 *
 * The stored media type wins when it is known, because a file's extension does
 * not always say what is inside it: an audio recording made in a browser is
 * `audio/webm`, and WebM is also a video container.
 *
 * @param path - Workspace-relative path.
 * @param mediaType - Media type the file was stored with, when it is known.
 * @returns The media kind, or `null` when it is not media we show inline.
 */
export const mediaKindOf = (path: string, mediaType?: string): MediaKind | null => {
  const family = (mediaType ?? '').split('/')[0]?.toLowerCase();
  if (family === 'image' || family === 'audio' || family === 'video') {
    return family;
  }
  /*
   * `application/pdf` is the one application type with a place in a note: a
   * file renamed to something else, or named with no extension at all, is still
   * a document somebody put there to read.
   */
  if ((mediaType ?? '').split(';')[0]?.trim().toLowerCase() === 'application/pdf') {
    return 'pdf';
  }

  const extension = extensionOf(path);
  for (const [kind, extensions] of Object.entries(MEDIA_EXTENSIONS)) {
    if ((extensions as readonly string[]).includes(extension)) {
      return kind as MediaKind;
    }
  }
  return null;
};

/**
 * Names a new attachment.
 *
 * Named after the attachment rather than the entry it was pasted into: a file
 * can be mentioned by more than one entry, and a paste happens before the entry
 * exists at all.
 *
 * @param id - Identifier, e.g. a UUID.
 * @param extension - Extension without a dot; anything else is rejected.
 * @returns The workspace-relative path.
 * @throws {Error} When the extension is not a plain, safe extension.
 */
export const attachmentPath = (id: string, extension: string): string => {
  const normalised = extension.replace(/^\./, '').toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(normalised)) {
    throw new Error(`Unsupported attachment extension: "${extension}".`);
  }
  if (!/^[a-zA-Z0-9-]+$/.test(id)) {
    throw new Error(`Unsupported attachment id: "${id}".`);
  }
  return `${ATTACHMENTS_DIRECTORY}/${id}.${normalised}`;
};

/**
 * Builds the Org link that points at an attachment.
 * @param path - Workspace-relative path.
 * @param label - What to call it, e.g. the name the user dropped. Omitted, the
 *   link renders as its target, which is what a UUID looks like.
 * @returns An inline link, e.g. `[[file:journal/attachments/a.png]]`.
 */
export const attachmentLink = (path: string, label?: string): string => {
  const trimmed = label?.trim() ?? '';
  return trimmed === '' ? `[[file:${path}]]` : `[[file:${path}][${trimmed}]]`;
};

/** Matches an inline `file:` link, capturing its target. */
const FILE_LINK_PATTERN = /\[\[file:([^\]\s]+)(?:\]\[([^\]]*))?\]\]/g;

/**
 * Finds the attachments a block of text points at.
 *
 * Duplicates collapse: a paragraph that mentions the same screenshot twice
 * shows it once.
 *
 * @param content - Org text.
 * @returns Workspace-relative paths, in the order they appear.
 */
export const attachmentPathsIn = (content: string): readonly string[] => {
  const found: string[] = [];
  for (const match of content.matchAll(FILE_LINK_PATTERN)) {
    const path = match[1] as string;
    if (!found.includes(path)) {
      found.push(path);
    }
  }
  return found;
};
