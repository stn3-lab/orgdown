import type { ReactNode } from 'react';

/** The quiet button that opens a folder or rebuilds something. */
export const VALUE_BUTTON_CLASS =
  'inline-flex h-8 items-center rounded-control border border-border-default px-3 text-label text-text-primary transition-colors hover:bg-bg-ui-hover';

/**
 * A path or identifier, drawn as what it is rather than as prose.
 *
 * Settings name files and folders; those are read character by character, so
 * they keep the mono face and are allowed to break anywhere.
 */
const ValueCode = ({ children }: { readonly children: ReactNode }) => (
  <code className="break-all font-mono text-caption text-text-secondary">{children}</code>
);

export default ValueCode;
