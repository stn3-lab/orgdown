/**
 * The command registry (`F-OE-002`).
 *
 * Everything a user can trigger declares itself here once: title, shortcut and
 * behaviour. Keyboard handlers, the command palette, slash commands
 * (`F-OE-015`), AI actions and, later, plugin contributions (`F-DP-003`) all
 * read from the same list, so a feature cannot become keyboard-only or
 * palette-invisible by accident.
 */

/** One triggerable action. */
export interface Command {
  /** Stable dotted identifier, e.g. `journal.capture`. */
  readonly id: string;
  /** Label shown in the palette. */
  readonly title: string;
  /** Extra search terms, so users find a command by what they call it. */
  readonly keywords?: readonly string[];
  /** Shortcut specification such as `Mod+Shift+P`. */
  readonly shortcut?: string;
  /**
   * How the key is written where a reader sees it, when that is not the
   * specification.
   *
   * `?` needs Shift on most layouts, so matching is declared as `Shift+?` while
   * the key a person presses is one character; showing the specification would
   * be showing the plumbing.
   */
  readonly shortcutLabel?: string;
  /**
   * Whether this command may be used while a text surface has focus.
   *
   * An editor owns every key while the caret is in it, which is right for
   * editing keys and wrong for the short list a writer reaches for *while*
   * writing: the command palette folds the document they are in (`ADR-0062`),
   * and the quick switcher is how they leave for the note they meant. Saying so
   * on the command keeps the rule where the need is, instead of a list of ids
   * inside the one keyboard listener.
   */
  readonly inEditor?: boolean;
  /** Performs the action. */
  run(): void | Promise<void>;
}

/** Registry that keeps commands and resolves them lazily. */
export interface CommandRegistry {
  /**
   * Adds a command.
   * @param id - Command id. Re-registering the same id replaces it.
   * @param resolve - Returns the current command, so the registry never holds a
   *   stale closure after a re-render.
   * @returns A function that removes the command.
   */
  register(id: string, resolve: () => Command): () => void;
  /** Every registered command, in registration order. */
  list(): readonly Command[];
  /**
   * Finds commands matching a query.
   * @param query - Free text; an empty query returns everything.
   */
  find(query: string): readonly Command[];
  /**
   * Runs a command.
   * @param id - Command id.
   * @returns `true` when a command ran, `false` when the id is unknown.
   */
  run(id: string): Promise<boolean>;
}

/**
 * Creates an empty registry.
 * @returns The registry.
 */
export const createCommandRegistry = (): CommandRegistry => {
  const entries = new Map<string, () => Command>();

  const list = (): readonly Command[] =>
    [...entries.values()].map((resolve) => resolve()).filter((command) => command.id !== '');

  return {
    register: (id, resolve) => {
      entries.set(id, resolve);
      return () => {
        // Only remove if this registration is still the current one; a later
        // registration of the same id must not be torn down by an earlier
        // component unmounting.
        if (entries.get(id) === resolve) {
          entries.delete(id);
        }
      };
    },

    list,

    find: (query) => {
      const needle = query.trim().toLowerCase();
      if (needle === '') {
        return list();
      }
      return list().filter((command) => {
        const haystack = [command.id, command.title, ...(command.keywords ?? [])]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
    },

    run: async (id) => {
      const resolve = entries.get(id);
      if (resolve === undefined) {
        return false;
      }
      await resolve().run();
      return true;
    },
  };
};
