/**
 * Ordering the notes list (`F-OE-005`).
 *
 * A list of names is for finding one; a list of what was touched last is for
 * coming back to work. Both are legitimate, and which one is wanted depends on
 * the moment — so the order is the user's choice, kept with the workspace the
 * way its layout is.
 *
 * Times come from the carrier (`ADR-0020`) and may be missing for a note the
 * carrier cannot answer for. Those go last rather than first: "I do not know
 * when this was written" is not "just now".
 */

import type { Note } from '@orgdown/orgdown-core';
import type { NotesSort } from '@/shared/lib/settings/preferences';

/**
 * Orders notes.
 *
 * Ties are broken by title in both orders, so a list of notes written in the
 * same second — or a carrier that cannot answer at all — still comes out in a
 * stable, predictable order rather than in whatever the filesystem returned.
 *
 * @param notes - Notes to order.
 * @param options - Which order, and the times the carrier could answer for.
 * @returns A new array; the input is not sorted in place.
 */
export const sortNotes = (
  notes: readonly Note[],
  options: {
    readonly order: NotesSort;
    readonly times?: ReadonlyMap<string, number> | undefined;
  },
): readonly Note[] => {
  const byTitle = [...notes].sort((left, right) => left.title.localeCompare(right.title));
  if (options.order === 'title') {
    return byTitle;
  }

  const times = options.times;
  return byTitle.sort((left, right) => {
    const leftTime = times?.get(left.slug);
    const rightTime = times?.get(right.slug);
    if (leftTime === undefined || rightTime === undefined) {
      // One of them is unknown: known times come first, and the unknown ones
      // keep the title order among themselves.
      return leftTime === rightTime ? 0 : leftTime === undefined ? 1 : -1;
    }
    return rightTime - leftTime;
  });
};
