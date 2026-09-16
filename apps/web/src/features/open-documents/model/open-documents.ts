/**
 * The notes a window has open (`F-OE-005` US-OE-005.1), and the ones the
 * workspace pins (`US-OE-005.8`).
 *
 * A **tab is a note**. The rail's places — the timeline, the tasks, the
 * calendar, the statistics — are where a reader goes; a document is what they
 * have open, and the two are different kinds of thing (`ADR-0089`). So this
 * module only ever talks about slugs, and every rule about the strip is
 * arithmetic over a list of them.
 *
 * Pure functions with the state passed in, so the rules can be read and tested
 * without a browser: opening, activating, closing (which has to choose what
 * comes forward), stepping through the strip, and reconciling the list with the
 * notes that actually exist.
 *
 * **Pinning belongs to the note, not to the tab.** A workspace keeps a short
 * list of the documents its reader works on every day (`pinnedNotes` in the
 * settings file), and the strip draws those notes first, in the order they were
 * pinned — so pinning a note, closing it, and opening it again puts it back
 * where it was rather than at the end. It is the same list the notes list groups
 * as 「固定」, which is what makes it a favourite rather than a tab flag.
 */

/**
 * How many tabs one window keeps.
 *
 * AC-OE-005.1 asks for at least twenty; past that the strip is a scrollbar
 * rather than a row of names, and the twenty-first document is a sign somebody
 * needs the notes list rather than another tab.
 */
export const MAX_OPEN_TABS = 20;

/**
 * How many notes one workspace may pin.
 *
 * A pinned note is drawn at the head of the strip, so the number is the width of
 * the strip: past this the group is a scrollbar rather than a set of documents
 * somebody works on daily. Older pins fall off the end rather than being
 * refused, because the note just pinned is the one being worked on.
 */
export const MAX_PINNED_NOTES = 8;

/**
 * How many closed notes the workspace remembers.
 *
 * A memory of what somebody just shut, not a history of their session: the
 * switcher offers these first when nothing has been typed, and one chord gives
 * back the most recent. Ten is enough for "it was the third one I closed" and
 * short enough that the list never becomes a second notes list.
 */
export const MAX_RECENTLY_CLOSED = 10;

/**
 * The state after a note's tab is closed.
 *
 * The note that was just closed goes to the front, and closing it twice moves it
 * rather than listing it twice — the list is "what I did last", and the last
 * thing anybody did is close it once.
 *
 * @param closed - What was closed recently, most recent first.
 * @param slug - The note whose tab just closed.
 * @returns The new list.
 */
export const rememberClosed = (
  closed: readonly string[],
  slug: string,
): readonly string[] => {
  const name = slug.trim();
  if (name === '') {
    return closed;
  }
  return [name, ...closed.filter((candidate) => candidate !== name)].slice(
    0,
    MAX_RECENTLY_CLOSED,
  );
};

/** The state after a note that is gone is forgotten (`forget`). */
export const forgetClosed = (closed: readonly string[], slug: string): readonly string[] =>
  closed.includes(slug) ? closed.filter((candidate) => candidate !== slug) : closed;

/** What a window has open, and which of them is in front. */
export interface OpenDocuments {
  /** Slugs, in the order their tabs stand. */
  readonly tabs: readonly string[];
  /** The slug in front, or `null` when nothing is open. */
  readonly active: string | null;
}

/** One tab as the strip draws it (`F-OE-005` US-OE-005.8). */
export interface OpenTab {
  /** The note the tab stands for. */
  readonly slug: string;
  /** Whether the workspace pins this note. */
  readonly pinned: boolean;
}

/** Nothing open: a workspace nobody has opened a note in. */
export const NO_OPEN_DOCUMENTS: OpenDocuments = { tabs: [], active: null };

/**
 * The strip in the order it is drawn.
 *
 * The pinned notes come first, in the order they were pinned, and everything
 * else follows in the order it was opened. Two orders rather than one sort:
 * "which of my favourites is where" is a fact the reader chose, and "which of
 * the rest did I open last" is a fact about the session — mixing them with one
 * comparator would make both of them drift.
 *
 * A pinned note that is not open is not a tab, so it is not drawn: the strip
 * says what is open (`ADR-0089`), and the notes list is where the favourites
 * that are not open are listed.
 *
 * @param documents - What is open now.
 * @param pinned - The notes the workspace pins, in pin order.
 * @returns The tabs, in the order the strip draws them.
 */
export const tabOrder = (
  documents: OpenDocuments,
  pinned: readonly string[],
): readonly OpenTab[] => {
  const open = new Set(documents.tabs);
  const heads = pinned
    .filter((slug) => open.has(slug))
    .map((slug) => ({ slug, pinned: true }));
  const rest = documents.tabs
    .filter((slug) => !pinned.includes(slug))
    .map((slug) => ({ slug, pinned: false }));
  return [...heads, ...rest];
};

/** Where a dragged tab was let go (`F-OE-005` AC-OE-005.1). */
export interface TabDrop {
  /** The tab it was dropped on. */
  readonly slug: string;
  /** `true` when it was dropped on the right-hand half of that tab. */
  readonly after: boolean;
}

/**
 * The two lists a move can change: what is open, and what is pinned.
 *
 * They travel together because a drop can change both — see {@link moveTab}.
 */
export interface TabPlacement {
  /** What is open afterwards, in the order the strip draws it. */
  readonly documents: OpenDocuments;
  /** What the workspace pins afterwards, in the order the strip draws it. */
  readonly pinned: readonly string[];
}

/**
 * The state after a tab is dragged to another place.
 *
 * A drop says *where the tab goes*, and the group it lands in says what that
 * means: a tab dropped among the pinned notes is pinned, and one dropped among
 * the rest is not. That is the gesture VS Code writes down for its own two rows
 * — "you can pin and unpin editors by dragging and dropping their tabs between
 * the two rows" (R70) — and it is the reason the divider between the groups is
 * drawn at all: it is the line a tab crosses.
 *
 * The order the reader leaves the strip in *is* the order: the pinned notes are
 * recorded in the order they are drawn, and so are the open ones, because both
 * lists are "the order somebody put them in" and a drag is somebody putting
 * them in an order.
 *
 * @param documents - What is open now.
 * @param pinned - The notes the workspace pins, in pin order.
 * @param from - The tab being dragged.
 * @param drop - Where it was let go.
 * @returns The new pair of lists, unchanged when the drop means nothing.
 */
export const moveTab = (
  documents: OpenDocuments,
  pinned: readonly string[],
  from: string,
  drop: TabDrop,
): TabPlacement => {
  const drawn = tabOrder(documents, pinned).map((tab) => tab.slug);
  const unchanged: TabPlacement = { documents, pinned };
  if (from === drop.slug || !drawn.includes(from) || !drawn.includes(drop.slug)) {
    return unchanged;
  }

  /*
   * The dragged tab is taken out first and put back beside the tab it was
   * dropped on, so "half of the target" means the same thing whichever side of
   * it the dragged tab came from.
   */
  const without = drawn.filter((slug) => slug !== from);
  const at = without.indexOf(drop.slug) + (drop.after ? 1 : 0);
  const placed = [...without.slice(0, at), from, ...without.slice(at)];

  const landsPinned = pinned.includes(drop.slug);
  const nextPinned = placed
    .filter((slug) => (slug === from ? landsPinned : pinned.includes(slug)))
    // Nine pins is one more than the head of a strip holds; the oldest falls
    // out, which is the same rule pinning one from the note page follows.
    .slice(-MAX_PINNED_NOTES);

  /*
   * What is open is every tab, in the order they are drawn: the pinned group is
   * the *head of that order* rather than a separate list of documents, which is
   * what `tabOrder` reads. A move that kept only the unpinned ones would close
   * the favourites — the strip draws what is open, and a note that is pinned is
   * still open.
   */
  return {
    documents: { tabs: placed, active: documents.active },
    pinned: nextPinned,
  };
};

/**
 * Where the tab in front moves when it is nudged one place (`AC-OE-005.1`).
 *
 * The keyboard's answer to a drag: the same {@link moveTab}, asked for the
 * neighbour one place along the drawn order. `null` at either end, because a
 * strip is a row rather than a ring — the wrap {@link stepDocument} does is for
 * *reading* the tabs, not for rearranging them.
 *
 * @param documents - What is open now.
 * @param pinned - The notes the workspace pins.
 * @param step - `1` for one place to the right, `-1` for one to the left.
 * @returns The drop to apply, or `null` when there is nowhere to go.
 */
export const nudgeDrop = (
  documents: OpenDocuments,
  pinned: readonly string[],
  step: number,
): TabDrop | null => {
  const active = documents.active;
  if (active === null || step === 0) {
    return null;
  }
  const order = tabOrder(documents, pinned).map((tab) => tab.slug);
  const neighbour = order[order.indexOf(active) + step];
  if (neighbour === undefined) {
    return null;
  }
  return { slug: neighbour, after: step > 0 };
};

/**
 * The state after a note is pinned.
 *
 * The order is the order they were pinned, and the list is what the strip draws
 * first: a set of documents that a reader chose once and then finds where they
 * put them.
 *
 * @param pinned - What the workspace pins now.
 * @param slug - The note to pin.
 * @returns The new list.
 */
export const pinNote = (pinned: readonly string[], slug: string): readonly string[] => {
  const name = slug.trim();
  if (name === '' || pinned.includes(name)) {
    return pinned;
  }
  return [...pinned, name].slice(-MAX_PINNED_NOTES);
};

/**
 * The state after a note is unpinned.
 *
 * @param pinned - What the workspace pins now.
 * @param slug - The note to unpin.
 * @returns The new list, or the same one when it was not pinned.
 */
export const unpinNote = (pinned: readonly string[], slug: string): readonly string[] =>
  pinned.includes(slug) ? pinned.filter((name) => name !== slug) : pinned;

/**
 * The state after a note is renamed.
 *
 * A pin is a name, and the name changed: leaving the old one would put a pin in
 * the list for a note that is not there any more, which is the one thing a
 * favourite list must not do.
 *
 * @param pinned - What the workspace pins now.
 * @param from - The note's old slug.
 * @param to - The note's new slug.
 * @returns The new list.
 */
export const renamePinned = (
  pinned: readonly string[],
  from: string,
  to: string,
): readonly string[] => (pinned.includes(from) ? pinned.map((name) => (name === from ? to : name)) : pinned);

/**
 * The state after a note is opened.
 *
 * Opening a note that is already open **activates** it rather than adding a
 * second tab for one file: two tabs onto one document would be two places to
 * write in it, and the second one would be wrong about what the first had just
 * saved.
 *
 * @param documents - What is open now.
 * @param slug - The note to open.
 * @param pinned - The notes the workspace pins; a pinned tab is not evicted.
 * @returns The new state.
 */
export const openDocument = (
  documents: OpenDocuments,
  slug: string,
  pinned: readonly string[] = [],
): OpenDocuments => {
  const name = slug.trim();
  if (name === '') {
    return documents;
  }
  if (documents.tabs.includes(name)) {
    return documents.active === name ? documents : { ...documents, active: name };
  }
  /*
   * A full strip keeps the same number of tabs rather than refusing the
   * twenty-first: the document just opened is the one being worked on, and the
   * oldest tab is the one least likely to be — unless it is pinned, because a
   * pin is a promise that the note stays where the reader put it
   * (AC-OE-005.6). With every tab pinned there is nothing left to give, so the
   * oldest one goes and the strip stays a strip.
   */
  const tabs = [...documents.tabs, name];
  while (tabs.length > MAX_OPEN_TABS) {
    /*
     * The tab just opened is never the one that goes — it is the one being
     * worked on — so eviction looks for the oldest tab that is neither the new
     * one nor a pin. With every tab pinned there is no such tab, and the oldest
     * remaining one goes instead: the strip stays a strip.
     */
    const unpinned = tabs.findIndex((tab) => tab !== name && !pinned.includes(tab));
    const oldest = tabs.findIndex((tab) => tab !== name);
    tabs.splice(unpinned === -1 ? oldest : unpinned, 1);
  }
  return { tabs, active: name };
};

/**
 * The state after a note is renamed.
 *
 * The tab is the note's name, and the name changed: a tab left pointing at the
 * old slug is a tab that opens a note which is not there. The tab keeps its
 * place in the strip, because renaming a document does not move it.
 *
 * @param documents - What is open now.
 * @param from - The note's old slug.
 * @param to - The note's new slug.
 * @returns The new state.
 */
export const renameTab = (
  documents: OpenDocuments,
  from: string,
  to: string,
): OpenDocuments => {
  if (!documents.tabs.includes(from)) {
    return documents;
  }
  const rename = (slug: string): string => (slug === from ? to : slug);
  return {
    tabs: documents.tabs.map(rename),
    active: documents.active === null ? null : rename(documents.active),
  };
};

/**
 * The state after a note is closed.
 *
 * What comes forward is the neighbour to the right, or the last tab when the
 * closed one was at the end — the behaviour every tabbed editor has, and the one
 * that keeps the reader where they were looking. Closing a note that is not open
 * changes nothing.
 *
 * @param documents - What is open now.
 * @param slug - The note to close.
 * @returns The new state.
 */
export const closeDocument = (documents: OpenDocuments, slug: string): OpenDocuments => {
  const index = documents.tabs.indexOf(slug);
  if (index === -1) {
    return documents;
  }

  const tabs = documents.tabs.filter((tab) => tab !== slug);
  if (documents.active !== slug) {
    return { tabs, active: documents.active };
  }
  const next = tabs[Math.min(index, tabs.length - 1)] ?? null;
  return { tabs, active: next };
};

/**
 * The state after every tab but the one in front is closed.
 *
 * A pinned note is not closed by this — "they do not close when using editor tab
 * commands such as Close Others or Close All" (R70, `ADR-0109` §2) — so the
 * strip afterwards is the tab being worked on and the reader's favourites, which
 * is exactly what somebody asking for this meant: *the rest of the clutter*.
 *
 * The tab in front stays in front; when nothing is in front, the first tab that
 * survives takes the address, because a strip with tabs and nothing in it is not
 * a state a window can be in.
 *
 * @param documents - What is open now.
 * @param pinned - The notes the workspace pins.
 * @returns The new state.
 */
export const closeOtherDocuments = (
  documents: OpenDocuments,
  pinned: readonly string[],
): OpenDocuments => {
  const keep = documents.active;
  const tabs = documents.tabs.filter((slug) => slug === keep || pinned.includes(slug));
  if (tabs.length === documents.tabs.length) {
    return documents;
  }
  return { tabs, active: keep !== null && tabs.includes(keep) ? keep : (tabs[0] ?? null) };
};

/**
 * The state after every tab is closed, except the pinned ones.
 *
 * "Close All" promises to close what is open; a pin is a promise that a note
 * stays where the reader put it, and the reference resolves it in the pin's
 * favour (R70, `ADR-0109` §2). With nothing pinned this is an empty strip, which
 * is the notes list — the same place closing the last tab by hand lands.
 *
 * @param documents - What is open now.
 * @param pinned - The notes the workspace pins.
 * @returns The new state.
 */
export const closeAllDocuments = (
  documents: OpenDocuments,
  pinned: readonly string[],
): OpenDocuments => {
  const tabs = documents.tabs.filter((slug) => pinned.includes(slug));
  if (tabs.length === documents.tabs.length) {
    return documents;
  }
  const active =
    documents.active !== null && tabs.includes(documents.active)
      ? documents.active
      : (tabs[0] ?? null);
  return { tabs, active };
};

/**
 * The state after stepping through the strip.
 *
 * Stepping wraps, because a strip is a ring: from the last tab, "next" is the
 * first one. With nothing open there is nowhere to step to.
 *
 * @param documents - What is open now.
 * @param step - `1` for the next tab, `-1` for the previous one.
 * @returns The new state.
 */
export const stepDocument = (documents: OpenDocuments, step: number): OpenDocuments => {
  if (documents.tabs.length === 0 || step === 0) {
    return documents;
  }
  const index = documents.active === null ? 0 : documents.tabs.indexOf(documents.active);
  const count = documents.tabs.length;
  const next = (((index + step) % count) + count) % count;
  return { ...documents, active: documents.tabs[next] ?? null };
};

/** The address the application starts at, and the one that means "resume". */
export const START_PATH = '/';

/**
 * Where a window should go when it starts.
 *
 * `null` means "stay where you are": nothing was open, or the address is a place
 * somebody **chose** rather than the application's own start. The distinction is
 * the point — opening OrgDown should hand back the note that was in front, and
 * clicking 时间线 in the rail should still mean the timeline (`ADR-0089`).
 *
 * @param pathname - The address the window is at.
 * @param active - The note that was in front, or `null`.
 * @returns The address to resume at, or `null`.
 */
export const resumePath = (pathname: string, active: string | null): string | null =>
  active === null || pathname !== START_PATH ? null : `/notes/${encodeURIComponent(active)}`;
