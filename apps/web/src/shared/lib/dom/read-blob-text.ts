/**
 * A blob's text.
 *
 * Through `FileReader` rather than `blob.text()`: the promise-returning form is
 * not in every environment this bundle is tested in, and a file the user chose
 * must not be the thing that notices. The same reasoning — and the same shape —
 * as the attachment carrier's `bytesOf` (`shared/lib/storage/shell-storage.ts`).
 *
 * @param blob - The file or blob.
 * @returns Its text, as UTF-8.
 */
export const readBlobText = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsText(blob);
  });
