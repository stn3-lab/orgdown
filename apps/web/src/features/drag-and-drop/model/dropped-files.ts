/**
 * Reading a drop (`F-CI-003`).
 *
 * A drag carries much more than files: text selections, links, a whole window
 * of markup. Only the file list is ours to act on, and everything else must be
 * left to the browser so dragging text into the editor keeps working exactly as
 * it did before this feature existed.
 */

/** The slice of `DataTransfer` this feature reads. */
export interface DataTransferLike {
  readonly files?: { readonly length: number; item(index: number): File | null };
  readonly types?: readonly string[];
}

/**
 * Reports whether a drag is carrying files.
 * @param dataTransfer - Drag payload.
 * @returns `true` when files are being dragged.
 */
export const isFileDrag = (dataTransfer: DataTransferLike | null | undefined): boolean => {
  if (dataTransfer === null || dataTransfer === undefined) {
    return false;
  }
  if ((dataTransfer.files?.length ?? 0) > 0) {
    return true;
  }
  // During `dragover` the file list is empty in most browsers, and the only
  // signal available is the type list.
  return (dataTransfer.types ?? []).includes('Files');
};

/**
 * Reads the files a drop carried.
 * @param dataTransfer - Drag payload.
 * @returns The files, in the order the platform listed them.
 */
export const filesFromDataTransfer = (
  dataTransfer: DataTransferLike | null | undefined,
): readonly File[] => {
  const files = dataTransfer?.files;
  if (files === undefined || files.length === 0) {
    return [];
  }

  const found: File[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files.item(index);
    if (file !== null) {
      found.push(file);
    }
  }
  return found;
};
