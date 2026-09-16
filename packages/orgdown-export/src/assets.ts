/**
 * A file a document points at, read by whoever can read it (`F-OI-001`).
 *
 * The export renderers turn text into text; they do not know where a workspace
 * keeps its attachments, and they must not — a `.docx` or an `.epub` written by
 * the command line has no repository behind it. So a picture arrives as bytes
 * and a media type, handed over by the caller, and a document exported without
 * one is still a document.
 */

/** One attachment, as the renderers need it. */
export interface ExportAsset {
  /** The file's bytes. */
  readonly bytes: Uint8Array;
  /** Media type as the workspace knows it, e.g. `image/png`. */
  readonly contentType: string;
}

/** Reads an attachment by the path a `file:` link carries. */
export type ExportAssetLoader = (path: string) => Promise<ExportAsset | null>;
