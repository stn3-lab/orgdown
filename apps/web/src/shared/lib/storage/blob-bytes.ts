/**
 * A blob's bytes.
 *
 * Through `FileReader` rather than `blob.arrayBuffer()`: the promise-returning
 * form is not in every environment this bundle runs and is tested in, and the
 * screens that need this — saving a screenshot, exporting a recording, taking
 * the workspace with you — must not be the thing that notices.
 *
 * It lives here rather than beside one of them because it is one fact about one
 * platform: four callers were each spelling it their own way, and the two that
 * spelled it `arrayBuffer()` worked in a browser and failed in a test carrier
 * (`ADR-0180`).
 *
 * @param blob - The blob to read.
 * @returns Its bytes.
 */
export const blobBytes = (blob: Blob): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsArrayBuffer(blob);
  });
