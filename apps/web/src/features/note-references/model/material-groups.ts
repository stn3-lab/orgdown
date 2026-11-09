/**
 * The paragraph a material is written beside.
 *
 * A reference is a link on one line, and a reader recognises it by the
 * paragraph around that line. Grouping by paragraph is therefore the material
 * margin's reading order: it follows the text rather than the order the index
 * happened to return.
 */

/** A line-bearing material, as the reference index reports it. */
interface LineMaterial {
  /** Zero-based line in the document that holds the link. */
  readonly line: number | null;
}

/** Where one paragraph begins in a document. */
export interface ParagraphLocation {
  /** One-based paragraph number, counting every non-empty run of lines. */
  readonly number: number;
  /** Zero-based line the paragraph begins on. */
  readonly line: number;
}

/** A line-to-paragraph lookup built once for one version of the text. */
export interface ParagraphIndex {
  /** Paragraph for each line, or `null` for a blank/out-of-range line. */
  readonly locations: readonly (ParagraphLocation | null)[];
  /** Reads one line's paragraph in constant time. */
  readonly at: (line: number) => ParagraphLocation | null;
}

/** One paragraph and the materials written in it. */
export interface MaterialGroup<T extends LineMaterial> {
  /** Stable key for the group. */
  readonly key: string;
  /** One-based paragraph number, or `null` when the line is not a paragraph. */
  readonly paragraph: number | null;
  /** Line used to place the group beside the editor. */
  readonly line: number;
  /** Materials in the order the index reported them. */
  readonly items: readonly T[];
}

/** What a material margin draws, and what it can only count. */
export interface GroupedMaterials<T extends LineMaterial> {
  /** Paragraph groups in reading order. */
  readonly groups: readonly MaterialGroup<T>[];
  /** Materials whose line no longer exists in the current text. */
  readonly unanchored: readonly T[];
  /** The paragraph lookup this grouping was built from. */
  readonly paragraphs: ParagraphIndex;
}

/**
 * Indexes every paragraph boundary in one pass.
 *
 * Callers that need the paragraph under a moving caret must not split and scan
 * the complete document once per key. Building this index when the text changes
 * makes every later lookup constant-time.
 *
 * @param text - The document's text.
 * @returns A reusable line-to-paragraph lookup.
 */
export const paragraphIndex = (text: string): ParagraphIndex => {
  const lines = text.split('\n');
  const locations = new Array<ParagraphLocation | null>(lines.length).fill(null);
  let number = 0;
  let current: ParagraphLocation | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    if ((lines[index] ?? '').trim() === '') {
      current = null;
      continue;
    }
    current ??= { number: ++number, line: index };
    locations[index] = current;
  }

  return {
    locations,
    at: (line) => locations[line] ?? null,
  };
};

/**
 * Finds the paragraph a line belongs to.
 *
 * Paragraphs are runs of non-empty lines. A blank line ends one; the next
 * non-empty line starts another. Headings are paragraphs too, because a
 * heading is a place in the text a reader can point at.
 *
 * @param text - The document's text.
 * @param line - Zero-based line to locate.
 * @returns The paragraph number and first line, or `null` for a blank/out-of-range line.
 */
export const paragraphAtLine = (
  text: string,
  line: number,
): ParagraphLocation | null => paragraphIndex(text).at(line);

/**
 * Groups materials by the paragraph that holds their reference line.
 *
 * @param materials - Materials in mention order.
 * @param text - The document's current text.
 * @param lineCount - Number of lines in the current document.
 * @returns Paragraph groups plus materials that cannot be placed.
 */
export const groupMaterialsByParagraph = <T extends LineMaterial>(
  materials: readonly T[],
  text: string,
  lineCount: number,
): GroupedMaterials<T> => {
  const paragraphs = paragraphIndex(text);
  const groups = new Map<
    string,
    { readonly paragraph: number; readonly line: number; readonly items: T[] }
  >();
  const unanchored: T[] = [];

  for (const material of materials) {
    if (
      material.line === null ||
      material.line < 0 ||
      material.line >= lineCount
    ) {
      unanchored.push(material);
      continue;
    }
    const paragraph = paragraphs.at(material.line);
    if (paragraph === null) {
      unanchored.push(material);
      continue;
    }
    const key = `paragraph:${String(paragraph.number)}`;
    const group = groups.get(key) ?? {
      paragraph: paragraph.number,
      line: paragraph.line,
      items: [],
    };
    group.items.push(material);
    groups.set(key, group);
  }

  return {
    groups: [...groups.entries()]
      .sort((left, right) => left[1].line - right[1].line)
      .map(([key, group]) => ({
        key,
        paragraph: group.paragraph,
        line: group.line,
        items: group.items,
      })),
    unanchored,
    paragraphs,
  };
};
