import type { FootnoteReference } from '@orgdown/orgdown-core';
import type { BacklinkSource } from '@/entities/journal-entry/api/journal-repository';

/** A footnote shown beside the line that cites it. */
export interface FootnoteMaterial {
  readonly kind: 'footnote';
  /** Stable key for one citation, including repeated references to a label. */
  readonly id: string;
  /** Human-readable marker, e.g. `脚注 1`. */
  readonly label: string;
  /** Footnote definitions have no journal day. */
  readonly day: '';
  /** Zero-based line holding the citation. */
  readonly line: number | null;
  /** Definition text, used as the card's quotation. */
  readonly context: string;
  /** Label as written in Org, or `''` for the anonymous inline form. */
  readonly marker: string;
  /** Whether the document contains the definition this citation names. */
  readonly hasDefinition: boolean;
}

/** Anything the document margin can show beside its text. */
export type NoteMaterial = BacklinkSource | FootnoteMaterial;

/**
 * Whether a material is a footnote rather than a link to another document.
 *
 * @param item - Material to test.
 * @returns `true` for a footnote citation.
 */
export const isFootnoteMaterial = (item: NoteMaterial): item is FootnoteMaterial =>
  item.kind === 'footnote';

/**
 * Turns core's footnote occurrences into margin materials.
 *
 * @param references - Footnote citations in document order.
 * @returns The materials the reference view can draw.
 */
export const footnoteMaterialsOf = (
  references: readonly FootnoteReference[],
): readonly FootnoteMaterial[] =>
  references.map((reference, position) => ({
    kind: 'footnote',
    id: `footnote:${reference.label}:${String(reference.index)}:${String(position)}`,
    label: reference.label === '' ? '脚注' : `脚注 ${reference.label}`,
    day: '',
    line: reference.line,
    context: reference.text,
    marker: reference.label,
    hasDefinition: reference.hasDefinition,
  }));

/**
 * Merges links and footnotes in the order they appear in the document.
 *
 * JavaScript's sort is stable, so two materials written on the same line keep
 * the order their sources reported.
 *
 * @param links - Links to other documents.
 * @param footnotes - Footnote citations.
 * @returns Materials in reading order.
 */
export const noteMaterials = (
  links: readonly BacklinkSource[],
  footnotes: readonly FootnoteMaterial[],
): readonly NoteMaterial[] =>
  [...links, ...footnotes].sort(
    (left, right) =>
      (left.line ?? Number.MAX_SAFE_INTEGER) - (right.line ?? Number.MAX_SAFE_INTEGER),
  );
