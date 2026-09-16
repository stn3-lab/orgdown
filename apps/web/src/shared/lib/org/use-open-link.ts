import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseReference } from '@orgdown/orgdown-core';
import type { LinkAction } from './classify-link';
import { useNoteNames } from './note-names';

/**
 * Follows a link, wherever it leads.
 *
 * One implementation so every surface agrees: a note reference is a route, a
 * journal reference is a place in the waterfall which only the journal page can
 * find, and a web link leaves in a new tab rather than replacing the workspace
 * the user is working in.
 *
 * @returns A function that opens one link.
 */
export const useOpenLink = (): ((action: LinkAction) => void) => {
  const navigate = useNavigate();
  /*
   * A name is resolved through the workspace (`ADR-0153`) rather than slugified
   * here: this is the one function that turns a link into a route, and the two
   * answers must not differ between a link that was clicked and a backlink that
   * was listed.
   */
  const notes = useNoteNames();

  return useCallback(
    (action: LinkAction) => {
      if (action === null) {
        return;
      }

      if (action.kind === 'external') {
        window.open(action.href, '_blank', 'noopener,noreferrer');
        return;
      }

      /*
       * A `file:` link points at an attachment. Where it can be shown it is
       * shown in place (`F-CI-002`), so there is nothing to navigate to here —
       * and a route for "the blob I just made" would outlive the blob.
       */
      if (action.kind === 'file') {
        return;
      }

      /*
       * A **name** is a note of that name (`ADR-0151`, `ADR-0153`), unless the
       * document it was written in claimed it for a `#+NAME:` block — which the
       * surface that rendered it knows and has already decided before calling
       * this.
       *
       * A name no note answers to is still a link, and it goes to the address it
       * would have: the note page is where "there is nothing here yet" is said,
       * and the word the user wrote travels in the address so that page can
       * offer to write it (`F-OE-009` AC-OE-009.1).
       */
      if (action.kind === 'name') {
        const slug = notes.slugOf(action.name);
        const address = notes.has(slug)
          ? `/notes/${slug}`
          : `/notes/${slug}?name=${encodeURIComponent(action.name)}`;
        navigate(address);
        return;
      }

      const reference = action.reference;
      const parsed = parseReference(reference);
      if (parsed === null) {
        return;
      }

      /*
       * A reference that names a section is a route *into* the note, so the
       * section travels as a query parameter: the note page is what knows how to
       * show it, and the router stays a router (`F-OE-009`).
       */
      const section = parsed.anchor === null ? '' : `?section=${encodeURIComponent(parsed.anchor)}`;
      navigate(
        parsed.kind === 'note'
          ? `/notes/${parsed.id}${section}`
          // The timeline's own address (`ADR-0026`): under `chatPlacement: 'home'`
          // the start address is the chat, and an entry link must still mean the
          // entry.
          : `/timeline?entry=${encodeURIComponent(parsed.id)}`,
      );
    },
    [navigate, notes],
  );
};
