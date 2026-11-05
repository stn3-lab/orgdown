/**
 * How Org's syntax is drawn while the text is being edited.
 *
 * `live` is Obsidian's *Live Preview*: the text is drawn as writing, and the
 * syntax of an element comes back while the caret is inside that element.
 * `line` is the Typora-shaped alternative: the caret's whole line is the source
 * and every other line is drawn. `source` shows every character all of the time.
 * The choice lives with the workspace because it is a reading habit, like the
 * journal's grouping — not a property of the machine
 * (`docs/design/obsidian-alignment.md`).
 */
export type EditorMode = 'live' | 'line' | 'source';

/** The modes, in the order the settings offer them. */
export const EDITOR_MODES: readonly EditorMode[] = ['live', 'line', 'source'];

/**
 * Live preview, because it is what the product is designed around: a note reads
 * as writing, and the file is one caret move away.
 */
export const DEFAULT_EDITOR_MODE: EditorMode = 'live';

/**
 * Whether a value from a settings file is a mode we understand.
 * @param value - Raw value.
 * @returns `true` when it is a mode.
 */
export const isEditorMode = (value: unknown): value is EditorMode =>
  typeof value === 'string' && (EDITOR_MODES as readonly string[]).includes(value);
