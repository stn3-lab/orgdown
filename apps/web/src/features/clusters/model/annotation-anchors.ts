/**
 * Where a workbench's materials sit in its main document (`ADR-0261`).
 *
 * The workbench already records the truth in Org text: a material is a
 * reference written on one line. The annotation view is therefore a reading of
 * those line numbers, not another membership list. A stale or unknown line is
 * shown as "not placed in the document" rather than guessed onto the nearest
 * sentence.
 */

import {
  parseInlineLink,
  parseReference,
  tokenizeOrgLine,
  type ReferenceKind,
} from '@orgdown/orgdown-core';

/** The part of a material the annotation view needs. */
export interface AnnotationMaterial {
  /** Stable document key, shared with the canvas. */
  readonly key: string;
  /** Zero-based line in the main document, or `null` when unknown. */
  readonly line: number | null;
}

/** One material in the annotation rail. */
export interface AnnotationPlacement<T extends AnnotationMaterial> {
  /** The material itself. */
  readonly material: T;
  /** Its zero-based line, or `null` when it cannot be placed. */
  readonly line: number | null;
  /** One-based number in the rail; `null` for unplaced material. */
  readonly number: number | null;
}

/** Both groups, plus the lookup used when a document line is activated. */
export interface AnnotationAnchors<T extends AnnotationMaterial> {
  /** Materials with a line that exists in the current document, in line order. */
  readonly anchored: readonly AnnotationPlacement<T>[];
  /** Materials whose reference line no longer exists, in mention order. */
  readonly unanchored: readonly AnnotationPlacement<T>[];
  /** Materials by the line they anchor, for selecting from the document. */
  readonly byLine: ReadonlyMap<number, readonly T[]>;
}

/**
 * Reads how the main document names a material on its reference line.
 *
 * The reference index answers with the target document's own title, which is
 * useful on the canvas. An annotation, however, is attached to the sentence the
 * person wrote: if that sentence says `[[…][那条记录]]`, the rail should say
 * 「那条记录」 rather than replacing it with the entry's first line.
 *
 * @param line - The main document's line, as the reference index returns it.
 * @param target - The document the line points at.
 * @param fallback - The index's own name, used when the line has no explicit label.
 * @returns The inline link's label, or the fallback.
 */
export const citationLabel = (
  line: string,
  target: { readonly kind: ReferenceKind; readonly id: string },
  fallback: string,
): string => {
  for (const token of tokenizeOrgLine(line)) {
    if (token.kind !== 'link') {
      continue;
    }
    const link = parseInlineLink(line.slice(token.start, token.end));
    if (link === null || link.label === link.target) {
      continue;
    }
    const parsed = parseReference(link.target);
    if (parsed?.kind === target.kind && parsed.id === target.id) {
      return link.label;
    }
  }
  return fallback;
};

/**
 * Reads annotation anchors from the materials and the document they annotate.
 *
 * @param materials - Materials in mention order.
 * @param lineCount - Number of lines in the current main document.
 * @returns Anchored and unanchored materials, with stable rail numbers.
 */
export const annotationAnchors = <T extends AnnotationMaterial>(
  materials: readonly T[],
  lineCount: number,
): AnnotationAnchors<T> => {
  const valid = materials
    .map((material, order) => ({ material, order }))
    .filter(
      (
        entry,
      ): entry is {
        readonly material: T & { readonly line: number };
        readonly order: number;
      } =>
        entry.material.line !== null &&
        entry.material.line >= 0 &&
        entry.material.line < lineCount,
    )
    .sort((left, right) => left.material.line - right.material.line || left.order - right.order);

  const byLine = new Map<number, T[]>();
  const anchored = valid.map((entry, index) => {
    const lineMaterials = byLine.get(entry.material.line) ?? [];
    lineMaterials.push(entry.material);
    byLine.set(entry.material.line, lineMaterials);
    return {
      material: entry.material,
      line: entry.material.line,
      number: index + 1,
    };
  });

  const unanchored = materials
    .filter(
      (material) =>
        material.line === null ||
        material.line < 0 ||
        material.line >= lineCount,
    )
    .map((material) => ({ material, line: null, number: null }));

  return { anchored, unanchored, byLine };
};
