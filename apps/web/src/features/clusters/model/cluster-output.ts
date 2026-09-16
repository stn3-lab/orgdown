/**
 * The output a board is for (`F-OE-013`, `ADR-0132`).
 *
 * A board holds the references; the thing they are for is named in the board's
 * own preamble as `#+OUTPUT: <标题>`. What is written there is a **title**, not a
 * path or an id, because that is what a person writing the line in Emacs types —
 * and the workspace already turns a title into a file (`noteSlug`), so the name
 * resolves without a second registry.
 *
 * Who produces it is a second line, `#+OUTPUT_BY: <插件 id>` (`ADR-0141`), and it
 * is a **name** for the same reason: a person can write it in Emacs, it survives
 * the plugin being uninstalled, and nothing about it is a second registry. No
 * line means the output is the note the title resolves to, written by the agent
 * pass the workbench has offered since `ADR-0130` — which is why the producer is
 * `null` rather than a special word.
 */

import { noteSlug } from '@orgdown/orgdown-core';

/** The output a board names. */
export interface BoardOutput {
  /** The name as the file spells it. */
  readonly title: string;
  /** The slug that name resolves to, which is where the note lives. */
  readonly slug: string;
  /**
   * The plugin id that produces it, or `null` when the agent pass writes the
   * note (`ADR-0141`).
   */
  readonly producer: string | null;
}

/**
 * Resolves the name a board gave its output.
 *
 * A board that names nothing has no output — which is a state, not an error:
 * the board says what it is for, and the file appears when there is something
 * to put in it. Whitespace and an empty line are the same as naming nothing.
 *
 * @param named - `#+OUTPUT:` as the note's preamble reads it.
 * @param producer - `#+OUTPUT_BY:` as the note's preamble reads it.
 * @returns The output, or `null` when the board does not name one.
 */
export const boardOutput = (
  named: string | null | undefined,
  producer: string | null | undefined,
): BoardOutput | null => {
  const title = (named ?? '').trim();
  if (title === '') {
    /*
     * A producer without an output names nothing: the line is about *what* the
     * workbench is for, and a board nobody has aimed has nothing for a plugin to
     * make. Ignoring it here rather than erroring keeps a half-written file
     * usable — the same reading `#+OUTPUT:` alone already gets.
     */
    return null;
  }
  const by = (producer ?? '').trim();
  return { title, slug: noteSlug(title), producer: by === '' ? null : by };
};

/** Where the output's own address sits, for the card and the header. */
export const outputHref = (slug: string): string => `/notes/${encodeURIComponent(slug)}`;
