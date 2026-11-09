import { createContext, useContext } from 'react';
import type { OutlineEntry } from './outline';

/** The outline a mounted document publishes to the window rail. */
export interface RegisteredNoteOutline {
  /** The document that owns these sections. */
  readonly slug: string;
  /** Sections in document order. */
  readonly entries: readonly OutlineEntry[];
  /** The section containing the caret, by anchor. */
  readonly current: string | null;
  /** Moves the editor to one section. */
  readonly onOpen: (anchor: string) => void;
}

export interface NoteOutlineContextValue {
  readonly outline: RegisteredNoteOutline | null;
  readonly publish: (outline: RegisteredNoteOutline) => void;
  readonly clear: (slug: string) => void;
}

const noop = (): void => undefined;

export const NoteOutlineContext = createContext<NoteOutlineContextValue>({
  outline: null,
  publish: noop,
  clear: noop,
});

/**
 * Reads the outline currently published by a document.
 *
 * A surface outside the provider sees no outline rather than failing: the rail
 * is also rendered in tests and in shells that have no document open.
 *
 * @returns The registered outline, or `null`.
 */
export const useRegisteredNoteOutline = (): RegisteredNoteOutline | null =>
  useContext(NoteOutlineContext).outline;

/**
 * Gives a document the two calls that publish and withdraw its outline.
 *
 * @returns Stable publisher functions.
 */
export const useNoteOutlinePublisher = (): Pick<
  NoteOutlineContextValue,
  'publish' | 'clear'
> => {
  const { publish, clear } = useContext(NoteOutlineContext);
  return { publish, clear };
};
