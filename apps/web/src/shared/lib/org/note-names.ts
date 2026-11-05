import { createContext, useContext } from 'react';
import { noteSlug } from '@orgdown/orgdown-core';

/**
 * How a name written in a link finds the note it names (`ADR-0153`).
 *
 * A surface that renders text does not hold the workspace, and it should not
 * have to: the answer is a workspace fact ("is there a note called that?"), and
 * the pages above it have it. So the resolution arrives as a function, and the
 * surfaces ask it the one question they have — *which slug does this name
 * address?*
 *
 * The answer is a slug rather than `null` on purpose: a name nobody has written
 * yet is still a link, and it still has an address — the one it would get if it
 * were written (`ADR-0061`: a dangling reference is said out loud, and creating
 * the note later is one click).
 */
export type ResolveNoteName = (name: string) => string;

/** What a surface can ask about the notes of the workspace it is in. */
export interface NoteLookup {
  /** The address a name written in a link points at. */
  readonly slugOf: ResolveNoteName;
  /**
   * Whether a note answers to that address right now.
   *
   * Asked where a link is *followed* rather than drawn: a link to a note nobody
   * has written yet is still a link, and the page it lands on is where "there is
   * nothing here — yet" can be said, with a way out (`F-OE-009` AC-OE-009.1).
   */
  readonly has: (slug: string) => boolean;
  /** The document's display title, falling back to its stable id. */
  readonly titleOf: (slug: string) => string;
  /** The document's optional display subtitle. */
  readonly subtitleOf: (slug: string) => string | null;
}

/**
 * What a surface does when nobody above it holds a workspace.
 *
 * The name's own slug — exactly what this application writes when it links to a
 * document it knows (`noteSlug`), and what it meant before titles could answer
 * for a name. Tests and Storybook render in this state, and so does the editor's
 * syntax highlighting, which runs before any workspace is in scope.
 *
 * @param name - The name as written in the link.
 * @returns The slug the name addresses.
 */
export const slugOfName: ResolveNoteName = (name) => noteSlug(name);

/**
 * The lookup a surface gets when no workspace is in scope.
 *
 * Names resolve to their own slug, and every address counts as taken: a surface
 * with no workspace to consult never claims something is missing.
 */
export const NO_NOTE_LOOKUP: NoteLookup = {
  slugOf: slugOfName,
  has: () => true,
  titleOf: (slug) => slug,
  subtitleOf: () => null,
};

/** The workspace's answers, put in scope by {@link NoteNameProvider}. */
export const NoteNameContext = createContext<NoteLookup>(NO_NOTE_LOOKUP);

/**
 * How this part of the tree resolves a written name, and whether a note is there.
 *
 * @returns The lookup in scope, or {@link NO_NOTE_LOOKUP}.
 */
export const useNoteNames = (): NoteLookup => useContext(NoteNameContext);
