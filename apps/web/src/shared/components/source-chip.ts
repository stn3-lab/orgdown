/**
 * One compact treatment for source text shown in the document flow.
 *
 * The editor and the reading surface use the same measurements so a source
 * range does not change height when a journal entry swaps renderers.
 */
export const SOURCE_CHIP_CLASS =
  'cm-org-source-chip inline-flex h-[var(--app-source-chip-height)] max-w-full box-border ' +
  'items-center rounded-[var(--app-source-chip-radius)] border border-border-subtle ' +
  'bg-bg-ui/80 px-1.5 font-mono text-caption leading-[var(--text-caption--line-height)] ' +
  'text-text-secondary';
