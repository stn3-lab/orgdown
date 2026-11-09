import { useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { documentAnchors } from '@orgdown/orgdown-core';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';
import {
  detectLinkFragment,
  filterLinkTargets,
  linkInsertion,
  type LinkFragment,
  type LinkRow,
  type LinkSection,
  type LinkTarget,
} from '../model/link-completion';

/**
 * The part of an editor's caret report that a picker needs.
 *
 * Written as a shape rather than imported from the editor, so this feature and
 * the editor stay independent: the editor reports, this decides, and the page
 * joins them (`F-OE-009`).
 */
export interface CaretReport {
  /** The line containing the caret, without its line ending. */
  readonly lineText: string;
  /** Absolute document offset where {@link lineText} begins. */
  readonly lineFrom: number;
  /** Caret offset. */
  readonly caret: number;
  /** Caret's bottom edge, relative to the editor container. */
  readonly bottom: number | null;
  /** Caret's left edge, relative to the editor container. */
  readonly left: number | null;
}

/** Where the picker goes, and what it is looking at. */
export interface LinkMenuState {
  readonly fragment: LinkFragment;
  readonly top: number | null;
  readonly left: number | null;
}

/** Whether the picker is listing notes, or the sections of one of them. */
export type LinkScope = 'notes' | 'sections';

/** What a component needs to show a link picker over an editor. */
export interface LinkCompletion {
  /** State for the menu, or `null` when no link is being typed. */
  readonly menu: LinkMenuState | null;
  /** Which level the picker is on. */
  readonly scope: LinkScope;
  /** Rows to show, already filtered and ranked. */
  readonly rows: readonly LinkRow[];
  /** Index of the highlighted row. */
  readonly activeIndex: number;
  /** Points the highlight at a row, for hover and for the arrow keys. */
  readonly setActiveIndex: (index: number) => void;
  /** Feed the editor's caret report here on every change. */
  readonly onCaretContext: (report: CaretReport) => void;
  /** Offer the editor's keys here; `true` means the picker took the key. */
  readonly onMenuKey: (key: string) => boolean;
  /** Writes the reference for a row, which is both a click and Enter. */
  readonly select: (index: number) => void;
}

export interface LinkCompletionOptions {
  /**
   * Writes the finished reference into the document.
   *
   * The caller owns the editor, so it does the writing; the picker only decides
   * what should be written and where.
   */
  readonly onWrite: (range: { readonly from: number; readonly to: number }, insertion: string) => void;
  /** Note to leave out of the list, usually the one being written. */
  readonly excludeSlug?: string | undefined;
}

/** The whole note, always the first row of a section list. */
const wholeNoteRow = (target: LinkTarget): LinkRow => ({
  id: `${target.slug}#`,
  label: target.title,
  detail: '整篇',
  level: null,
});

const sectionRow = (section: LinkSection): LinkRow => ({
  id: section.anchor,
  label: section.title,
  // Named blocks are labelled: a paragraph drawn as a heading would be a small
  // lie about the document.
  detail: section.kind === 'block' ? '块' : null,
  level: section.level,
});

/**
 * Offers a note picker for `[[` while writing (`F-OE-009` US-OE-009.2).
 *
 * One hook because every writing surface needs the same behaviour — the compose
 * box, a note being written, an entry being edited — and a second copy of "which
 * keys belong to the menu" is a second chance to get Enter wrong.
 *
 * Typing `[[` lists notes. Tab (or `→`) on a highlighted note opens its
 * sections, where the first row is the whole note again: Enter twice still
 * writes a plain reference, so the fast path stays fast.
 *
 * @param options - How to write, and what not to offer.
 * @returns The menu state, the rows, and the handlers a surface needs.
 */
export const useLinkCompletion = ({
  onWrite,
  excludeSlug,
}: LinkCompletionOptions): LinkCompletion => {
  const noteRepository = useNoteRepository();
  const [menu, setMenu] = useState<LinkMenuState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  /** The note whose sections are being listed, if the picker drilled in. */
  const [opened, setOpened] = useState<LinkTarget | null>(null);

  /*
   * Notes are read when a link is started rather than when the editor opens:
   * most sessions never type `[[`, and a workspace read nobody asked for is a
   * workspace read nobody wanted.
   */
  const notes = useRequest(async () => noteRepository.list(), { ready: menu !== null });

  /*
   * The note that was opened is read for its headings. One read, on the step
   * that needs it — the same reason the list itself is not read up front.
   */
  const openedNote = useRequest(
    async () => (opened === null ? null : noteRepository.read(opened.slug)),
    { ready: opened !== null, refreshDeps: [opened?.slug] },
  );

  /*
   * A note that links to itself would never show up in anyone's backlinks,
   * which is a small trap to leave in a picker.
   */
  const targets =
    menu === null
      ? []
      : filterLinkTargets(
          (notes.data ?? []).filter((note) => note.slug !== excludeSlug),
          menu.fragment.query,
        );

  const sections: readonly LinkSection[] =
    opened === null || openedNote.data === null || openedNote.data === undefined
      ? []
      : /*
         * Headings **and** named blocks (`ADR-0018`): both are places inside the
         * note, so both are things a `[[…]]` can point at. A block has no depth
         * of its own, which is why the picker shows it flush left.
         */
        documentAnchors(openedNote.data.body).map((anchor) => ({
          anchor: anchor.anchor,
          title: anchor.title,
          level: anchor.level ?? 1,
          kind: anchor.kind,
        }));

  const rows: readonly LinkRow[] =
    opened === null
      ? targets.map(({ target, match }) => ({
          id: target.slug,
          label: target.title,
          /*
           * A row offered for an **alias** says so: the detail is normally the
           * slug (the address a reader may also know it by), and a note whose
           * title does not contain what was typed needs the matched name there
           * instead, or the row looks like a mistake (`ADR-0197`).
           */
          detail: match?.via === 'alias' ? match.name : target.slug,
          level: null,
        }))
      : [wholeNoteRow(opened), ...sections.map(sectionRow)];

  const close = useMemoizedFn(() => {
    setMenu(null);
    setOpened(null);
    setActiveIndex(0);
  });

  const select = useMemoizedFn((index: number) => {
    if (menu === null) {
      return;
    }
    const range = { from: menu.fragment.start, to: menu.fragment.end };

    if (opened === null) {
      const chosen = targets[index];
      if (chosen !== undefined) {
        onWrite(range, linkInsertion(chosen.target));
        close();
      }
      return;
    }

    if (index === 0) {
      onWrite(range, linkInsertion(opened));
    } else {
      const section = sections[index - 1];
      if (section !== undefined) {
        onWrite(range, linkInsertion(opened, section));
      }
    }
    close();
  });

  const onCaretContext = useMemoizedFn((report: CaretReport) => {
    const local = detectLinkFragment(
      report.lineText,
      report.caret - report.lineFrom,
    );
    const fragment =
      local === null
        ? null
        : {
            query: local.query,
            start: report.lineFrom + local.start,
            end: report.caret,
          };
    setMenu(fragment === null ? null : { fragment, top: report.bottom, left: report.left });
    if (fragment === null) {
      // Walking away from the link closes whatever it had opened.
      setOpened(null);
    }
  });

  const onMenuKey = useMemoizedFn((key: string) => {
    if (menu === null) {
      return false;
    }

    const count = Math.max(rows.length, 1);
    if (key === 'ArrowDown') {
      setActiveIndex((index) => (index + 1) % count);
      return true;
    }
    if (key === 'ArrowUp') {
      setActiveIndex((index) => (index - 1 + count) % count);
      return true;
    }
    // Tab opens a note's sections; on the section list it picks, like Enter.
    if ((key === 'Tab' || key === 'ArrowRight') && opened === null) {
      const chosen = targets[activeIndex];
      if (chosen !== undefined) {
        setOpened(chosen.target);
        setActiveIndex(0);
      }
      return true;
    }
    if (key === 'Enter' || key === 'Tab') {
      select(activeIndex);
      // Consumed even when nothing matches: a half-typed link is not a line to
      // split, and the menu says so on screen.
      return true;
    }
    if (key === 'Escape') {
      close();
      return true;
    }
    return false;
  });

  return {
    menu,
    scope: opened === null ? 'notes' : 'sections',
    rows,
    activeIndex,
    setActiveIndex,
    onCaretContext,
    onMenuKey,
    select,
  };
};
