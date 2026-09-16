/**
 * Triggers a browser download of a binary file.
 *
 * The sibling of `downloadText`, and separate from it for one reason: a
 * `Blob` built from a string is UTF-8 text, and a `.docx` is not text at all.
 * The object URL is revoked here for the same reason it is there — a URL that
 * nobody revokes outlives the download.
 *
 * @param fileName - Suggested file name.
 * @param bytes - File contents.
 * @param mimeType - MIME type of the file.
 */
export const downloadBytes = (
  fileName: string,
  bytes: Uint8Array,
  mimeType: string,
): void => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
};
