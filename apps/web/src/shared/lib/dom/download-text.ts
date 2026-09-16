/**
 * Triggers a browser download of a text file.
 *
 * Kept in one place so the object URL is always revoked, which is easy to
 * forget at the call site and leaks memory for the lifetime of the document.
 *
 * @param fileName - Suggested file name.
 * @param text - File contents.
 * @param mimeType - MIME type; defaults to UTF-8 plain text.
 */
export const downloadText = (
  fileName: string,
  text: string,
  mimeType = 'text/plain;charset=utf-8',
): void => {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
};
