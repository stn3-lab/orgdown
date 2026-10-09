/**
 * Whether the writing surface draws values as shapes (`ADR-0257`).
 *
 * `editorMode` answers how much of the *file* is on screen while writing
 * (`ADR-0044`): `source` shows every character, `live` draws what the punctuation
 * meant. This setting is the next question in the same family, and it is a
 * setting of its own because it trades something different: a `TODO`, a
 * `[#A]`, a `:tag:` and a `<2026-09-21 Mon>` are **values** rather than
 * punctuation, and the mode that hides them is the mode that decides the reader
 * may not see the file's own spelling of them.
 *
 * Off is the default, and it is the same line `ADR-0044` §3 drew: what can be
 * left out without losing anything is punctuation; a value is information, and a
 * surface that quietly redraws it is a surface that lies. Turning it on asks for
 * the reader's view while writing — the shapes the reading surface has drawn
 * since `ADR-0057`/`ADR-0058` — and the source still comes back the moment the
 * caret enters the element.
 *
 * It lives with the workspace rather than the machine, like the editing mode
 * itself: it is a reading habit, and habits travel with the notes.
 */

/**
 * The file's own spelling, because values are information (`ADR-0044` §3).
 */
export const DEFAULT_RENDER_VALUES = false;

/**
 * Whether a value from a settings file is an answer we understand.
 *
 * A reader rather than a cast, so that a `renderValues: "yes"` written by hand
 * falls back to the default instead of becoming a truthy string that turns the
 * mode on for a reason nobody can see.
 *
 * @param value - Raw value from `.orgdown/config.json`.
 * @returns `true` when it is a boolean.
 */
export const isRenderValues = (value: unknown): value is boolean => typeof value === 'boolean';
