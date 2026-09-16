/**
 * The lines on a workbench (`F-OE-013`, `ADR-0128`).
 *
 * An edge is a **link in the text**, read from whichever document wrote it: the
 * board citing a material, a material citing the board, the output citing what
 * it used, or one material citing another. Nothing is stored for it and no
 * syntax was invented — the canvas draws the sentences that already exist, which
 * is the same rule the materials themselves follow (`ADR-0132`).
 *
 * Direction is the one the link has: the arrow leaves the document that did the
 * citing. A relation with a *name* ("this supports that", "this contradicts
 * that") is prose around the link — the two sentences in the demo, which cite
 * each other, are the honest picture of what a typed edge would have to say.
 */

/** One line on the canvas, between two nodes. */
export interface ClusterEdge {
  /** Node key the link leaves. */
  readonly from: string;
  /** Node key the link arrives at. */
  readonly to: string;
  /**
   * Whether a document of this workbench wrote the link.
   *
   * The board and its output are what the workbench *is* (`ADR-0132`), so their
   * lines read as "this is part of the work" and are drawn solid; a line written
   * by a material reads as "this one points at that one" and is dashed. The
   * canvas can tell them apart without asking the documents again.
   */
  readonly fromWorkbench: boolean;
}

/**
 * Turns the links among the nodes on a canvas into edges.
 *
 * Only links **between two nodes that are on the canvas** are kept: a material
 * citing something the workbench is not holding is not a line to nowhere, it is
 * just not this workbench's business. A link repeated in the same document (the
 * same source used twice) is one edge, and a document citing itself is not an
 * edge at all.
 *
 * @param nodes - Node keys on the canvas, the board and its output first.
 * @param own - Node key → the document id that node *is* (`board` →
 *   `note:<board slug>`), for the nodes this workbench owns. A link to one of
 *   those documents arrives at the node, not at a material.
 * @param outgoing - For each node key, the ids its text links to
 *   (`note:reading`, `journal:<id>`), in mention order.
 * @returns The edges, in a stable order: the board's first, then the rest.
 */
export const clusterEdges = (
  nodes: readonly string[],
  own: ReadonlyMap<string, string>,
  outgoing: ReadonlyMap<string, readonly string[]>,
): readonly ClusterEdge[] => {
  /** A target id, as the node it is on this canvas. */
  const keyOf = (id: string): string => {
    for (const [key, documentId] of own) {
      if (documentId === id) {
        return key;
      }
    }
    return id;
  };
  const known = new Set(nodes);
  const edges: ClusterEdge[] = [];
  const seen = new Set<string>();

  for (const from of nodes) {
    for (const raw of outgoing.get(from) ?? []) {
      const target = keyOf(raw);
      if (!known.has(target) || target === from) {
        continue;
      }
      const key = `${from}\u0000${target}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      edges.push({ from, to: target, fromWorkbench: own.has(from) });
    }
  }

  return edges;
};
