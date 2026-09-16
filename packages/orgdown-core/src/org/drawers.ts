/**
 * Drawers (`F-OE-003`).
 *
 * A drawer is a named region of a document — `:PROPERTIES:` under a heading,
 * `:LOGBOOK:` after a task, `:END:` closing either. Org uses them for metadata
 * and for the record of what happened, and Emacs writes them whether or not
 * anybody asked, so every file that has been through Org has some.
 *
 * What counts as a drawer is a question about Org's syntax, which means it is
 * answered here and asked by whoever needs it: the exporter that renders one as
 * a block, and the editor that folds one shut.
 *
 * ```org
 * :LOGBOOK:
 * - State "DONE" from "TODO" [2026-09-14 Mon 09:12]
 * :END:
 * ```
 */

/** A drawer, and where it sits. */
export interface OrgDrawer {
  /**
   * Name as written, without the colons.
   *
   * Left as the user wrote it; a caller that wants `PROPERTIES` in capitals can
   * say so, and one that compares names is the caller that should normalise.
   */
  readonly name: string;
  /** Zero-based line of the opening `:NAME:`. */
  readonly startLine: number;
  /** Zero-based line of the closing `:END:`, or `null` when it never closes. */
  readonly endLine: number | null;
}

/**
 * Matches one `:KEY: value` line.
 *
 * The name has to be the whole key, and the value is whatever follows — a
 * property with nothing after it is a key with an empty value, not a malformed
 * line.
 */
const PROPERTY_LINE = /^\s*:([A-Za-z0-9_]+):\s?(.*)$/;

/** One property written inside a drawer. */
export interface DrawerProperty {
  /** Zero-based line it was written on. */
  readonly lineIndex: number;
  /** The key, as written but without its colons. */
  readonly key: string;
  /** What follows, trimmed; `''` when the key stands alone. */
  readonly value: string;
}

/**
 * Reads one `:KEY: value` line.
 *
 * Exported because two readers need this rule and only one of them is here: the
 * document parser builds a heading's property map with it, and the reading
 * surface draws a property drawer with it. A second pattern would be a second
 * answer to "what is a property".
 *
 * @param line - A single line of Org text.
 * @returns The key and value, or `null` when the line is not a property.
 */
export const parseDrawerProperty = (
  line: string,
): { readonly key: string; readonly value: string } | null => {
  const match = PROPERTY_LINE.exec(line);
  return match === null ? null : { key: match[1] as string, value: (match[2] as string).trim() };
};

/**
 * The properties written between a drawer's delimiters, in document order.
 *
 * The `:NAME:` and `:END:` lines are not properties and are not returned: they
 * are the drawer's own punctuation, and a reader that drew them would be showing
 * the wrapping rather than the contents.
 *
 * @param lines - The document's lines.
 * @param drawer - The drawer to read: the line that opened it, and the line that
 *   closed it — or `null` when nothing did, in which case the contents run to the
 *   end of the document, exactly as `findDrawers` reports it.
 * @returns The properties, in the order they were written.
 */
export const drawerProperties = (
  lines: readonly string[],
  drawer: { readonly startLine: number; readonly endLine: number | null },
): readonly DrawerProperty[] => {
  /*
   * The bound is exclusive: a closed drawer's last line is `:END:`, and a drawer
   * that never closed has no such line to leave out.
   */
  const last = drawer.endLine ?? lines.length;
  const properties: DrawerProperty[] = [];
  // The opening line is the drawer's name and the last is `:END:`; neither is a
  // property of the thing it describes.
  for (let index = drawer.startLine + 1; index < last; index += 1) {
    const property = parseDrawerProperty(lines[index] ?? '');
    if (property !== null) {
      properties.push({ lineIndex: index, ...property });
    }
  }
  return properties;
};

/**
 * Matches a line that opens a drawer.
 *
 * The name has to be the whole line: `:Note: something` is a property, not a
 * drawer, and reading it as one would swallow the text after it.
 */
const OPENS_DRAWER = /^\s*:([A-Za-z0-9_-]+):\s*$/;

/** Matches the line that closes one, case-insensitively as Org does. */
const CLOSES_DRAWER = /^\s*:END:\s*$/i;

/**
 * Reads the drawer a line opens.
 * @param line - Line to inspect.
 * @returns The name as written, or `null` when the line opens no drawer.
 */
export const drawerNameOf = (line: string): string | null => {
  const match = OPENS_DRAWER.exec(line);
  if (match === null || match[1].toUpperCase() === 'END') {
    return null;
  }
  return match[1];
};

/**
 * Whether a line closes the open drawer.
 * @param line - Line to inspect.
 * @returns `true` for `:END:`.
 */
export const isDrawerEnd = (line: string): boolean => CLOSES_DRAWER.test(line);

/**
 * Finds every drawer in a document.
 *
 * Drawers do not nest: an opening inside one is text, which is how Org reads a
 * logbook that happens to contain a `:Note:` line. A drawer that is never closed
 * is reported with `endLine: null` rather than quietly dropped — the caller
 * decides what an unfinished drawer means, and for the exporter it means "runs
 * to the end of the file".
 *
 * @param content - Whole document or note body.
 * @returns The drawers, in document order.
 */
export const findDrawers = (content: string): readonly OrgDrawer[] => {
  const lines = content.split('\n');
  const drawers: OrgDrawer[] = [];
  let open: { readonly name: string; readonly startLine: number } | null = null;

  // A plain loop rather than a callback: the open drawer is state, and a
  // callback body would hide the assignments from the type checker.
  for (const [index, line] of lines.entries()) {
    if (open !== null) {
      if (isDrawerEnd(line)) {
        drawers.push({ name: open.name, startLine: open.startLine, endLine: index });
        open = null;
      }
      continue;
    }

    const name = drawerNameOf(line);
    if (name !== null) {
      open = { name, startLine: index };
    }
  }

  if (open !== null) {
    drawers.push({ name: open.name, startLine: open.startLine, endLine: null });
  }

  return drawers;
};
