/**
 * Named blocks: the unit below a section (`F-OE-001`, `ADR-0018`).
 *
 * A section is a heading, which is coarse: "see that note" and "see that thing
 * you said in it" are different intentions, and the second one is what people
 * mean. A block is a paragraph, a table, a figure or a list run, and it becomes
 * addressable when someone names it with Org's own `#+NAME:` keyword:
 *
 * ```org
 * #+NAME: 间隔的那句话
 * 每次"想起来"都在加固那条路径。
 * ```
 *
 * The name lives in the file, so it survives copying, syncing and opening in
 * Emacs; nothing is generated, and a paragraph nobody named is simply not
 * addressable (`ADR-0002`, `ADR-0018`).
 */

/** Matches `#+NAME: value`, indented or not. */
const NAME_KEYWORD = /^\s*#\+NAME:\s*(.*)$/;

/** One named block. */
export interface NamedBlock {
  /** The name, as written. */
  readonly name: string;
  /** Zero-based index of the `#+NAME:` line. */
  readonly line: number;
  /**
   * Zero-based index of the block's first content line.
   *
   * What a reference to this block lands on. Kept as a line rather than a range
   * because that is what a reader is sent to; how far the element extends is a
   * rendering question the element itself answers.
   */
  readonly contentLine: number;
  /** First line of the block, trimmed — what a picker shows. */
  readonly title: string;
}

/**
 * Lists the named blocks of a document, in order.
 *
 * The keyword names whatever comes next, which is Org's rule; a `#+NAME:` with
 * nothing after it is not a block, because there would be nothing to send a
 * reader to.
 *
 * @param content - Whole document or note body.
 * @returns The named blocks, in document order.
 */
export const namedBlocks = (content: string): readonly NamedBlock[] => {
  const lines = content.split('\n');
  const blocks: NamedBlock[] = [];

  lines.forEach((line, index) => {
    const match = NAME_KEYWORD.exec(line);
    if (match === null) {
      return;
    }

    const name = (match[1] as string).trim();
    const contentLine = index + 1;
    if (name === '' || contentLine >= lines.length) {
      return;
    }

    blocks.push({
      name,
      line: index,
      contentLine,
      title: (lines[contentLine] as string).trim(),
    });
  });

  return blocks;
};

/**
 * Finds the block a name refers to.
 *
 * A name is a label a person types, so it is matched ignoring case and
 * surrounding whitespace — the same courtesy tags get. Two blocks with one name
 * are the user's ambiguity rather than something to reject: the first wins,
 * which is the rule `ADR-0018` states.
 *
 * @param content - Whole document or note body.
 * @param name - Name from a reference, without the brackets.
 * @returns The block, or `null` when the document has no such name.
 */
export const findNamedBlock = (content: string, name: string): NamedBlock | null => {
  const wanted = name.trim().toLowerCase();
  if (wanted === '') {
    return null;
  }

  return (
    namedBlocks(content).find((block) => block.name.trim().toLowerCase() === wanted) ?? null
  );
};
